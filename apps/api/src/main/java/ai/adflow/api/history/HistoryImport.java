package ai.adflow.api.history;

import ai.adflow.api.store.OwnerScoped;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/** 지난 광고 가져오기 한 번의 진행 상태와 결과 (기능 9). 다시 가져오면 새 행이 생기고 옛 광고는 대체된다. */
@Entity
@Table(name = "history_imports")
public class HistoryImport extends OwnerScoped {

  public static final String BRAND = "brand";
  public static final String CLIENT = "client";

  public static final String RUNNING = "running";
  public static final String DONE = "done";
  public static final String FAILED = "failed";

  @Column(name = "scope_type", nullable = false)
  private String scopeType;

  @Column(name = "scope_id", nullable = false)
  private String scopeId;

  @Column(name = "ad_account_id", nullable = false)
  private String adAccountId;

  /** running · done · failed */
  @Column(nullable = false)
  private String status;

  /** 0~100. 진행 막대에 쓴다. */
  private Integer progress;

  @Column(name = "ad_count")
  private Integer adCount;

  @Column(length = 500)
  private String error;

  /** 가설 후보 3개까지. [{"element":"headline","hypothesis":"…"}] 모양의 JSON 글자. */
  @JsonIgnore
  @Column(length = 4000)
  private String candidates;

  @Column(name = "started_at", nullable = false)
  private String startedAt;

  @Column(name = "finished_at")
  private String finishedAt;

  public String getScopeType() { return scopeType; }
  public void setScopeType(String v) { this.scopeType = v; }
  public String getScopeId() { return scopeId; }
  public void setScopeId(String v) { this.scopeId = v; }
  public String getAdAccountId() { return adAccountId; }
  public void setAdAccountId(String v) { this.adAccountId = v; }
  public String getStatus() { return status; }
  public void setStatus(String v) { this.status = v; }
  public Integer getProgress() { return progress; }
  public void setProgress(Integer v) { this.progress = v; }
  public Integer getAdCount() { return adCount; }
  public void setAdCount(Integer v) { this.adCount = v; }
  public String getError() { return error; }
  public void setError(String v) { this.error = v; }
  public String getCandidates() { return candidates; }
  public void setCandidates(String v) { this.candidates = v; }
  public String getStartedAt() { return startedAt; }
  public void setStartedAt(String v) { this.startedAt = v; }
  public String getFinishedAt() { return finishedAt; }
  public void setFinishedAt(String v) { this.finishedAt = v; }
}
