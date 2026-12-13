import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import com.master_thesis.maturity_assessment.assessments.controllers.AssessmentController;
import com.master_thesis.maturity_assessment.assessments.models.*;
import com.master_thesis.maturity_assessment.assessments.repository.*;
import com.master_thesis.maturity_assessment.assessments.services.*;
import com.master_thesis.maturity_assessment.assessments.shared.*;
import com.master_thesis.maturity_assessment.auth.models.User;
import com.master_thesis.maturity_assessment.auth.repository.UserRepository;
import com.master_thesis.maturity_assessment.campaigns.controllers.CampaignController;
import com.master_thesis.maturity_assessment.campaigns.repository.*;
import com.master_thesis.maturity_assessment.campaigns.services.CampaignService;
import com.master_thesis.maturity_assessment.maturity_models.controllers.MaturityModelController;
import com.master_thesis.maturity_assessment.maturity_models.repository.*;
import com.master_thesis.maturity_assessment.maturity_models.services.*;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.orm.jpa.*;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.data.jpa.repository.support.JpaRepositoryFactory;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import java.nio.file.*;
import java.util.*;
import java.net.InetSocketAddress;
import com.sun.net.httpserver.HttpServer;

/** Verification harness only. Real repositories/services/controllers, read-only JDBC.
 * No Spring application initializers, HTTP mutation routes, scheduler or mail.
 * MockMvc exercises route binding/serialization with actual persisted principals;
 * the production JWT/filter chain is outside this harness's scope.
 * Compile outside backend/target/classes to preserve the reviewed fingerprint.
 */
public class ReadOnlyHistoricalApiCheck implements AutoCloseable {
  static final long[] IDS={1,2,3,4,5,20,21,26,27,28,539,540,542,560,561,562};
  final ObjectMapper json=new ObjectMapper().findAndRegisterModules().disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
  final jakarta.persistence.EntityManagerFactory factory;
  final TransactionTemplate tx;
  final JdbcTemplate db;
  final MockMvc http;
  final UserRepository users;
  final AssessmentRepository assessments;
  final CampaignRepository campaigns;
  ReadOnlyHistoricalApiCheck() {
    String url=Objects.requireNonNull(System.getenv("SCORING_DB_URL"));
    if (!url.contains("localhost:5432/maturity-db") && !url.contains("127.0.0.1:5432/maturity-db")) throw new IllegalArgumentException("Local development database required");
    if (!url.contains("default_transaction_read_only")) throw new IllegalArgumentException("Enforced JDBC read-only option required");
    var source=new DriverManagerDataSource(url,System.getenv("SCORING_DB_USER"),System.getenv("SCORING_DB_PASSWORD")); db=new JdbcTemplate(source);
    var bean=new LocalContainerEntityManagerFactoryBean();bean.setDataSource(source);bean.setPackagesToScan("com.master_thesis.maturity_assessment");bean.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
    bean.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto","none","hibernate.show_sql","false","hibernate.physical_naming_strategy","org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy"));bean.afterPropertiesSet();factory=bean.getObject();
    var manager=new JpaTransactionManager(factory);manager.setDataSource(source);tx=new TransactionTemplate(manager);tx.setReadOnly(true);
    var em=SharedEntityManagerCreator.createSharedEntityManager(factory);var repos=new JpaRepositoryFactory(em);
    assessments=repos.getRepository(AssessmentRepository.class);users=repos.getRepository(UserRepository.class);campaigns=repos.getRepository(CampaignRepository.class);
    var dimensions=repos.getRepository(DimensionResultRepository.class);var models=repos.getRepository(MaturityModelRepository.class);var evidence=repos.getRepository(EvidenceRepository.class);
    var grants=repos.getRepository(CollaborationGrantRepository.class);var assignments=repos.getRepository(ModuleAssignmentRepository.class);
    var access=new AssessmentAccess(grants,assignments,users,em);var availability=new AssessmentAvailabilityPolicy();ReflectionTestUtils.setField(access,"availability",availability);
    var scoring=new AssessmentService(assessments,dimensions,models,evidence,repos.getRepository(QuestionEvaluationRepository.class),users,new MaturityScoringService(),json,new EvidenceLifecycleService(evidence,models),null,access);ReflectionTestUtils.setField(scoring,"availability",availability);
    var evidenceService=new EvidenceService(evidence,null,assessments,repos.getRepository(PracticeRepository.class),repos.getRepository(QuestionRepository.class),scoring,null);ReflectionTestUtils.setField(evidenceService,"access",access);
    var modelService=new MaturityModelService();ReflectionTestUtils.setField(modelService,"maturityModelRepository",models);ReflectionTestUtils.setField(modelService,"assessmentRepository",assessments);ReflectionTestUtils.setField(modelService,"objectMapper",json);
    var campaignService=new CampaignService(campaigns,repos.getRepository(CampaignParticipantRepository.class),assessments,dimensions,models,null,null,null,null,access,repos.getRepository(PracticeSessionRepository.class),assignments,grants);
    ReflectionTestUtils.setField(campaignService,"progress",new com.master_thesis.maturity_assessment.campaigns.services.CampaignProgressReader(repos.getRepository(QuestionEvaluationRepository.class),repos.getRepository(AssessmentLogRepository.class),json));ReflectionTestUtils.setField(campaignService,"entities",em);ReflectionTestUtils.setField(campaignService,"json",json);ReflectionTestUtils.setField(campaignService,"jdbc",db);ReflectionTestUtils.setField(campaignService,"contributions",new ModuleContributionService(db));
    http=MockMvcBuilders.standaloneSetup(new AssessmentController(scoring,evidenceService,null,null,json),new MaturityModelController(modelService,null),new CampaignController(campaignService,null,null,null)).setMessageConverters(new MappingJackson2HttpMessageConverter(json)).build();
  }
  String get(String path) {
    return tx.execute(status->{
      db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY");
      try {
        User actor;
        if(path.startsWith("/api/v1/assessments/")){
          long id=Long.parseLong(path.substring(path.lastIndexOf('/')+1));if(Arrays.stream(IDS).noneMatch(x->x==id))throw new IllegalArgumentException("Outside verification scope");
          actor=assessments.findById(id).orElseThrow().getUser();
        }else if(path.startsWith("/api/v1/campaigns/")){
          long id=Long.parseLong(path.split("/")[4]);if(id!=840&&id!=864)throw new IllegalArgumentException("Outside campaign scope");actor=campaigns.findById(id).orElseThrow().getCreatedBy();
        }else if(path.startsWith("/api/v1/maturity-model/")){
          long id=Long.parseLong(path.substring(path.lastIndexOf('/')+1));if(!Set.of(2L,3L,4L,5L,6L,14L,16L,17L,893L,894L).contains(id))throw new IllegalArgumentException("Outside model scope");actor=users.findById(1L).orElseThrow();
        }else throw new IllegalArgumentException("GET result/model routes only");
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(actor,null,actor.getAuthorities()));
        var response=http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(path)).andReturn().getResponse();
        if(response.getStatus()!=200)throw new IllegalStateException("GET "+path+" -> "+response.getStatus());
        return response.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
      }catch(Exception e){throw new RuntimeException(e);}finally{SecurityContextHolder.clearContext();}
    });
  }
  public void close(){factory.close();}
  public static void main(String[] args)throws Exception{
    var check=new ReadOnlyHistoricalApiCheck();
    if(args[0].equals("capture")){
      try(check){var out=check.json.createObjectNode();var responses=out.putArray("assessments");Set<Long> models=new TreeSet<>();
        for(long id:IDS){var result=check.json.readTree(check.get("/api/v1/assessments/"+id));responses.add(result);models.add(result.path("maturityModelId").asLong());}
        var defs=out.putArray("models");for(long id:models)defs.add(check.json.readTree(check.get("/api/v1/maturity-model/"+id)));
        var cohorts=out.putArray("campaigns");for(long id:new long[]{840,864})cohorts.add(check.json.readTree(check.get("/api/v1/campaigns/"+id+"/results")));
        Files.writeString(Path.of(args[1]),check.json.writerWithDefaultPrettyPrinter().writeValueAsString(out)+"\n");System.out.println("Captured actual GETs: 16 assessments, 10 original models, 2 dynamic campaign results; JDBC/transactions READ ONLY.");
      }
    }else if(args[0].equals("serve")){
      var server=HttpServer.create(new InetSocketAddress("127.0.0.1",3191),0);
      server.createContext("/api/v1/",exchange->{
        try{if(!exchange.getRequestMethod().equals("GET"))throw new IllegalArgumentException("Read-only bridge");byte[] body=check.get(exchange.getRequestURI().getPath()).getBytes(java.nio.charset.StandardCharsets.UTF_8);exchange.getResponseHeaders().set("Content-Type","application/json; charset=utf-8");exchange.sendResponseHeaders(200,body.length);exchange.getResponseBody().write(body);}
        catch(Exception e){e.printStackTrace();exchange.sendResponseHeaders(500,0);}finally{exchange.close();}
      });server.start();System.out.println("READ_ONLY_RESULT_BRIDGE_READY 127.0.0.1:3191");
      Runtime.getRuntime().addShutdownHook(new Thread(()->{server.stop(0);check.close();}));
    }else throw new IllegalArgumentException("capture PATH | serve");
  }
}
