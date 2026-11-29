package ai.adflow.api.account;

import org.springframework.data.jpa.repository.JpaRepository;

interface ClientAccountRepository extends JpaRepository<ClientAccount, String> {}

interface EmailTokenRepository extends JpaRepository<EmailToken, String> {}

interface LoginMethodRepository extends JpaRepository<LoginMethod, String> {
  java.util.List<LoginMethod> findByEmail(String email);
}
