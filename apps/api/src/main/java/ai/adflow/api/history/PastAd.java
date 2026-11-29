package ai.adflow.api.history;

import ai.adflow.api.store.OwnerScoped;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/**
 * Meta 에서 가져온 지난 광고 하나 (기능 9). "과거 기록 (참고)" 로만 쓴다 — 브랜드 지식이 아니다 (정책서 14.3).
 * scopeType 은 brand(브랜드 프로필) 또는 client(계약 전 진단 중인 고객사)다.
 */
@Entity
@Table(name = "past_ads")
public class PastAd extends OwnerScoped {

  @Column(name = "scope_type", nullable = false)
  private String scopeType;

  @Column(name = "scope_id", nullable = false)
  private String scopeId;

  @Column(name = "import_id", nullable = false)
  private String importId;

  @Column(name = "ad_id", nullable = false)
  private String adId;

  private String name;

  @Column(length = 1000)
  private String headline;

  @Column(name = "primary_text", length = 4000)
  private String primaryText;

  @Column(name = "image_url", length = 2048)
  private String imageUrl;

  @Column(name = "started_at")
  private String startedAt;

  @Column(name = "ended_at")
  private String endedAt;

  private Double spend;
  private Double ctr;
  private Integer impressions;
  private Integer clicks;

  public String getScopeType() { return scopeType; }
  public void setScopeType(String v) { this.scopeType = v; }
  public String getScopeId() { return scopeId; }
  public void setScopeId(String v) { this.scopeId = v; }
  public String getImportId() { return importId; }
  public void setImportId(String v) { this.importId = v; }
  public String getAdId() { return adId; }
  public void setAdId(String v) { this.adId = v; }
  public String getName() { return name; }
  public void setName(String v) { this.name = v; }
  public String getHeadline() { return headline; }
  public void setHeadline(String v) { this.headline = v; }
  public String getPrimaryText() { return primaryText; }
  public void setPrimaryText(String v) { this.primaryText = v; }
  public String getImageUrl() { return imageUrl; }
  public void setImageUrl(String v) { this.imageUrl = v; }
  public String getStartedAt() { return startedAt; }
  public void setStartedAt(String v) { this.startedAt = v; }
  public String getEndedAt() { return endedAt; }
  public void setEndedAt(String v) { this.endedAt = v; }
  public Double getSpend() { return spend; }
  public void setSpend(Double v) { this.spend = v; }
  public Double getCtr() { return ctr; }
  public void setCtr(Double v) { this.ctr = v; }
  public Integer getImpressions() { return impressions; }
  public void setImpressions(Integer v) { this.impressions = v; }
  public Integer getClicks() { return clicks; }
  public void setClicks(Integer v) { this.clicks = v; }
}
