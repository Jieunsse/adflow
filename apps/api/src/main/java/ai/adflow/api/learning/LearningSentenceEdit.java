package ai.adflow.api.learning;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** 문장을 고칠 때마다 한 줄씩 남기는 이력 (정책서 14.2). 고치거나 지우지 않는다. */
@Entity
@Table(name = "learning_sentence_edits")
public class LearningSentenceEdit {

  @Id private String id;

  @Column(name = "learning_id", nullable = false)
  private String learningId;

  @Column(name = "workspace_id", nullable = false)
  private String workspaceId;

  @Column(name = "edited_by", nullable = false)
  private String editedBy;

  @Column(name = "edited_at", nullable = false)
  private String editedAt;

  @Column(name = "before_text", length = 400)
  private String before;

  @Column(name = "after_text", length = 400)
  private String after;

  protected LearningSentenceEdit() {}

  public LearningSentenceEdit(
      String id, String learningId, String workspaceId, String editedBy, String editedAt, String before, String after) {
    this.id = id;
    this.learningId = learningId;
    this.workspaceId = workspaceId;
    this.editedBy = editedBy;
    this.editedAt = editedAt;
    this.before = before;
    this.after = after;
  }

  public String getId() { return id; }
  public String getLearningId() { return learningId; }
  public String getEditedBy() { return editedBy; }
  public String getEditedAt() { return editedAt; }
  public String getBefore() { return before; }
  public String getAfter() { return after; }
}
