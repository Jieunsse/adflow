package ai.adflow.api.tournament;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 워크스페이스의 소재 검수 설정 (정책서 9.6). 행이 없으면 "본인 검수 허용"이 켜진 것으로 본다 — 콘텐츠 마케터를
 * 뽑기 전이 기본 상태라서다. 팀장이 설정에서 끈다.
 */
@Entity
@Table(name = "review_settings")
public class ReviewSettings {

  @Id
  @Column(name = "workspace_id")
  private String workspaceId;

  @Column(name = "self_review_allowed")
  private Boolean selfReviewAllowed;

  protected ReviewSettings() {}

  public ReviewSettings(String workspaceId, boolean selfReviewAllowed) {
    this.workspaceId = workspaceId;
    this.selfReviewAllowed = selfReviewAllowed;
  }

  public String getWorkspaceId() { return workspaceId; }
  public boolean isSelfReviewAllowed() { return !Boolean.FALSE.equals(selfReviewAllowed); }
  public void setSelfReviewAllowed(boolean v) { this.selfReviewAllowed = v; }
}
