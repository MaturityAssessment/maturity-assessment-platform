package com.master_thesis.maturity_assessment.config;

import jakarta.servlet.FilterChain;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;
import java.io.IOException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.http.HttpHeaders;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;

@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return "GET".equals(request.getMethod()) && requestPath(request).matches("/api/v1/public/campaign-reports/[0-9]+");
    }

    private static final Logger logger = LoggerFactory.getLogger(JwtAuthFilter.class);
    private UserDetailsService userDetailsService;
    private JwtUtils jwtUtils;

    @Autowired
    public void setUserDetailsService(UserDetailsService userDetailsService) {
        this.userDetailsService = userDetailsService;
    }

    @Autowired
    public void setJwtUtils(JwtUtils jwtUtils) {
        this.jwtUtils = jwtUtils;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        final String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        String userEmail = null;
        final String jwtToken;

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        jwtToken = authHeader.substring(7);
        try {
            userEmail = jwtUtils.extractUsername(jwtToken);
        } catch (ExpiredJwtException e) {
            SecurityContextHolder.clearContext();
            logger.warn("JWT token expired for request {} {}", request.getMethod(), request.getRequestURI());
            filterChain.doFilter(request, response);
            return;
        } catch (JwtException | IllegalArgumentException e) {
            SecurityContextHolder.clearContext();
            logger.warn("Invalid JWT token for request {} {}: {}", request.getMethod(), request.getRequestURI(),
                    e.getMessage());
            filterChain.doFilter(request, response);
            return;
        }

        if (userEmail != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                UserDetails userDetails = userDetailsService.loadUserByUsername(userEmail);

                if (jwtUtils.validateToken(jwtToken, userDetails)) {
                    if (userDetails instanceof User user && user.isPasswordChangeRequired()
                            && !isPasswordChangeRequest(request)) {
                        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        response.setContentType("application/json");
                        new ObjectMapper().writeValue(response.getWriter(), new ErrorResponse(
                                "PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing."));
                        return;
                    }
                    if (userDetails instanceof User user && user.isProfileCompletionRequired()
                            && !isPasswordChangeRequest(request)
                            && !("PUT".equals(request.getMethod()) && "/api/v1/user/me/profile".equals(requestPath(request)))) {
                        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        response.setContentType("application/json");
                        new ObjectMapper().writeValue(response.getWriter(), new ErrorResponse(
                                "PROFILE_COMPLETION_REQUIRED", "Complete your name before continuing."));
                        return;
                    }
                    if (userDetails instanceof User user && !user.hasOrganizationDataAccess()
                            && !isRestrictedAccountRequest(request)
                            && !(user.canBrowseModels() && isModelBrowseRequest(request))) {
                        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                        response.setContentType("application/json");
                        response.setHeader("Cache-Control", "no-store");
                        new ObjectMapper().writeValue(response.getWriter(), new ErrorResponse(
                                "ORGANIZATION_ACCESS_REQUIRED", "Organization data access is " + user.getOrganizationAccess() + "."));
                        return;
                    }
                    UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(
                            userDetails,
                            null,
                            userDetails.getAuthorities());
                    authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                    SecurityContextHolder.getContext().setAuthentication(authToken);
                }
            } catch (ExpiredJwtException e) {
                SecurityContextHolder.clearContext();
                logger.warn("JWT token expired during validation for request {} {}", request.getMethod(),
                        request.getRequestURI());
            } catch (JwtException | IllegalArgumentException e) {
                SecurityContextHolder.clearContext();
                logger.warn("Invalid JWT token during validation for request {} {}: {}", request.getMethod(),
                        request.getRequestURI(), e.getMessage());
            } catch (UsernameNotFoundException e) {
                logger.warn("JWT token contains username '{}' that doesn't exist in database", userEmail);
            }
        }
        filterChain.doFilter(request, response);
    }

    private String requestPath(HttpServletRequest request) {
        String servletPath = request.getServletPath();
        return servletPath == null || servletPath.isEmpty()
            ? request.getRequestURI().substring(request.getContextPath().length()) : servletPath;
    }

    private boolean isModelBrowseRequest(HttpServletRequest request) {
        if (!"GET".equals(request.getMethod())) return false;
        String path = requestPath(request);
        return path.matches("/api/v1/maturity-model(?:/[0-9]+(?:/versions)?|/active)?")
            || path.matches("/api/v1/domain(?:/[0-9]+|/with-models)?");
    }

    private boolean isRestrictedAccountRequest(HttpServletRequest request) {
        String path = requestPath(request);
        String method = request.getMethod();
        return path.startsWith("/api/v1/auth/")
            || ("GET".equals(method) && ("/api/v1/user/me".equals(path) || "/api/v1/organizations/me".equals(path)))
            || ("PUT".equals(method) && ("/api/v1/user/me/password".equals(path)
                || "/api/v1/user/me/profile".equals(path) || "/api/v1/organizations/me/role".equals(path)
                || "/api/v1/user/me/help-tour-preferences".equals(path)
                || path.matches("/api/v1/user/me/help-tours/[^/]+/(complete|dismiss-prompt)")))
            || ("POST".equals(method) && path.matches("/api/v1/organizations/invitations/[^/]+/accept"));
    }

    private boolean isPasswordChangeRequest(HttpServletRequest request) {
        String path = requestPath(request);
        return ("GET".equals(request.getMethod()) && "/api/v1/user/me".equals(path))
                || ("PUT".equals(request.getMethod()) && "/api/v1/user/me/password".equals(path))
                || ("POST".equals(request.getMethod()) && "/api/v1/auth/refresh".equals(path))
                || ("POST".equals(request.getMethod()) && "/api/v1/auth/login".equals(path));
    }

}
