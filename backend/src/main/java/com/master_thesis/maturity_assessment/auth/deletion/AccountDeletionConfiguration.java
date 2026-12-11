package com.master_thesis.maturity_assessment.auth.deletion;

@org.springframework.context.annotation.Configuration
class AccountDeletionConfiguration {
    @org.springframework.context.annotation.Bean
    java.time.Clock accountDeletionClock() { return java.time.Clock.systemUTC(); }
}
