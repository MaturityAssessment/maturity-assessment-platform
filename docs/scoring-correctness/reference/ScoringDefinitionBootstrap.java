import java.util.Map;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;

public class ScoringDefinitionBootstrap {
    public static void main(String[] args) throws Exception {
        final String disposable = "jdbc:postgresql://127.0.0.1:55439/scoring_definitions";
        var source = new DriverManagerDataSource(disposable, "renato-desktop", "");
        try (var connection = source.getConnection()) {
            if (!connection.getMetaData().getURL().equals(disposable)) throw new IllegalStateException("Wrong database");
        }
        var bean = new LocalContainerEntityManagerFactoryBean();
        bean.setDataSource(source);
        bean.setPackagesToScan("com.master_thesis.maturity_assessment");
        bean.setJpaVendorAdapter(new HibernateJpaVendorAdapter());
        bean.setJpaPropertyMap(Map.of("hibernate.hbm2ddl.auto", "update", "hibernate.show_sql", "false",
                "hibernate.physical_naming_strategy", "org.hibernate.boot.model.naming.CamelCaseToUnderscoresNamingStrategy",
                "hibernate.implicit_naming_strategy", "org.springframework.boot.orm.jpa.hibernate.SpringImplicitNamingStrategy",
                "hibernate.hbm2ddl.halt_on_error", "true"));
        bean.afterPropertiesSet();
        bean.getObject().close();
        System.out.println("Disposable definition schema bootstrap complete; no application initializers used.");
    }
}
