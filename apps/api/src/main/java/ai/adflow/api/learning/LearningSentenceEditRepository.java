package ai.adflow.api.learning;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LearningSentenceEditRepository extends JpaRepository<LearningSentenceEdit, String> {

  List<LearningSentenceEdit> findByLearningIdAndWorkspaceIdOrderByEditedAtDesc(String learningId, String workspaceId);
}
