package com.master_thesis.maturity_assessment.auth.services;

import com.master_thesis.maturity_assessment.auth.models.RefreshToken;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.repository.RefreshTokenRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Date;
import java.util.Optional;
import java.util.UUID;

@Service
public class RefreshTokenService {

    @org.springframework.beans.factory.annotation.Autowired
    private AccountIdentityLock identities;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entities;
    private final RefreshTokenRepository refreshTokenRepository;

    @Value("${jwt.refresh-token.expiration:2592000000}")
    private long refreshTokenExpiration;

    public RefreshTokenService(RefreshTokenRepository refreshTokenRepository) {
        this.refreshTokenRepository = refreshTokenRepository;
    }

    @Transactional
    public RefreshToken createRefreshToken(User user) {
        long authenticatedVersion = user.getPasswordVersion();
        identities.existingAccount(user.getId());
        User current = entities.find(User.class,user.getId(),jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (current == null) throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED,"Account unavailable.");
        entities.refresh(current);
        if (!current.isEnabled() || !current.isCredentialsNonExpired() || current.getOrganization().isClosed()
                || current.getPasswordVersion() != authenticatedVersion)
            throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED,"Account unavailable.");
        user = current;
        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setPasswordVersion(user.getPasswordVersion());
        refreshToken.setToken(UUID.randomUUID().toString());
        refreshToken.setExpiryDate(new Date(System.currentTimeMillis() + refreshTokenExpiration));
        refreshToken.setCreatedAt(new Date(System.currentTimeMillis()));
        refreshToken.setRevoked(false);
        return refreshTokenRepository.save(refreshToken);
    }

    public Optional<RefreshToken> findByToken(String token) {
        return refreshTokenRepository.findByToken(token);
    }

    @Transactional
    public RefreshToken verifyExpiration(RefreshToken token) {
        identities.invitations();
        if (token.getExpiryDate().before(new Date())) {
            refreshTokenRepository.delete(token);
            throw new RuntimeException("Refresh token was expired. Please make a new signin request");
        }
        return token;
    }

    @Transactional
    public void revokeRefreshToken(String token) {
        identities.invitations();
        Optional<RefreshToken> refreshToken = refreshTokenRepository.findByToken(token);
        if (refreshToken.isPresent()) {
            RefreshToken tokenEntity = refreshToken.get();
            tokenEntity.setRevoked(true);
            refreshTokenRepository.save(tokenEntity);
        }
    }

    @Transactional
    public void revokeAllUserTokens(User user) {
        identities.invitations();
        refreshTokenRepository.deleteByUser(user);
    }

    @Transactional
    public void deleteExpiredTokens() {
        identities.invitations();
        refreshTokenRepository.deleteByExpiryDateBefore(new Date());
    }

    @Transactional
    public boolean validateRefreshToken(String token) {
        Optional<RefreshToken> refreshTokenOpt = refreshTokenRepository.findByToken(token);
        if (refreshTokenOpt.isEmpty()) {
            return false;
        }
        RefreshToken refreshToken = refreshTokenOpt.get();
        if (refreshToken.getRevoked()
                || refreshToken.getPasswordVersion() != refreshToken.getUser().getPasswordVersion()) {
            return false;
        }
        try {
            verifyExpiration(refreshToken);
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }
}

