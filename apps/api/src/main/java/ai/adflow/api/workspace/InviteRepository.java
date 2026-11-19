package ai.adflow.api.workspace;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InviteRepository extends JpaRepository<Invite, String> {

  Optional<Invite> findByTokenHash(String tokenHash);

  List<Invite> findByEmailAndUsedAtIsNull(String email);

  List<Invite> findByWorkspaceIdAndBrandProfileIdAndUsedAtIsNullOrderByCreatedAtDesc(
      String workspaceId, String brandProfileId);
}
