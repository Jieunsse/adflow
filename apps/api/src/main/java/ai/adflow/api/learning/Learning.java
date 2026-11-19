package ai.adflow.api.learning;

import ai.adflow.api.store.OwnerScoped;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

/**
 * 배운 것 기록 (기능 4, 정책서 14절). 판정이 끝나거나 판정 불가가 된 라운드마다 하나씩 서버가 만든다.
 * id 는 "{실험 id}_r{라운드 번호}" 다.
 *
 * <p>숫자·결과·바꾼 요소는 만들 때 정하고 고치지 않는다. 사람은 문장만 고치고 확정·보관한다. 지우지 않는다.
 */
@Entity
@Table(name = "learnings")
public class Learning extends OwnerScoped {

  @Column(name = "brand_profile_id", nullable = false)
  private String brandProfileId;

  @Column(name = "tournament_id", nullable = false)
  private String tournamentId;

  @Column(name = "product_name")
  private String productName;

  @Column(name = "round_index", nullable = false)
  private Integer roundIndex;

  /** 바꾼 요소. headline · primary_text. */
  private String axis;

  @Column(length = 1000)
  private String hypothesis;

  /** challenger_won · champion_won · no_difference · unjudgeable */
  @Column(nullable = false)
  private String result;

  @Column(name = "ctr_a")
  private Double ctrA;

  @Column(name = "ctr_b")
  private Double ctrB;

  private Double confidence;

  @Column(name = "impression_shortfall")
  private Integer impressionShortfall;

  private Double spend;

  @Column(length = 400)
  private String sentence;

  /** draft · confirmed · archived */
  @Column(nullable = false)
  private String status;

  @Column(name = "archive_reason", length = 400)
  private String archiveReason;

  @Column(name = "decided_by")
  private String decidedBy;

  @Column(name = "decided_at")
  private String decidedAt;

  @Column(name = "sentence_edited_by")
  private String sentenceEditedBy;

  @Column(name = "sentence_edited_at")
  private String sentenceEditedAt;

  @Column(name = "created_at", nullable = false)
  private String createdAt;

  /** 판정 때 굳혀 둔 두 소재(기준 A, 도전 B)와 지표. 상세 화면이 실험을 다시 열지 않고 보여 준다 (화면 4-2). */
  @Column(name = "champion_headline", length = 1000)
  private String championHeadline;

  @Column(name = "champion_text", length = 4000)
  private String championText;

  @Column(name = "champion_image", length = 2048)
  private String championImage;

  @Column(name = "challenger_headline", length = 1000)
  private String challengerHeadline;

  @Column(name = "challenger_text", length = 4000)
  private String challengerText;

  @Column(name = "challenger_image", length = 2048)
  private String challengerImage;

  @Column(name = "impressions_a")
  private Integer impressionsA;

  @Column(name = "impressions_b")
  private Integer impressionsB;

  @Column(name = "clicks_a")
  private Integer clicksA;

  @Column(name = "clicks_b")
  private Integer clicksB;

  @Column(name = "started_at")
  private String startedAt;

  /** 이 지식이 소재를 만드는 데 쓰인 횟수. 기존 행은 null(0 으로 본다). */
  @Column(name = "used_count")
  private Integer usedCount;

  public String getChampionHeadline() { return championHeadline; }
  public void setChampionHeadline(String v) { this.championHeadline = v; }
  public String getChampionText() { return championText; }
  public void setChampionText(String v) { this.championText = v; }
  public String getChampionImage() { return championImage; }
  public void setChampionImage(String v) { this.championImage = v; }
  public String getChallengerHeadline() { return challengerHeadline; }
  public void setChallengerHeadline(String v) { this.challengerHeadline = v; }
  public String getChallengerText() { return challengerText; }
  public void setChallengerText(String v) { this.challengerText = v; }
  public String getChallengerImage() { return challengerImage; }
  public void setChallengerImage(String v) { this.challengerImage = v; }
  public Integer getImpressionsA() { return impressionsA; }
  public void setImpressionsA(Integer v) { this.impressionsA = v; }
  public Integer getImpressionsB() { return impressionsB; }
  public void setImpressionsB(Integer v) { this.impressionsB = v; }
  public Integer getClicksA() { return clicksA; }
  public void setClicksA(Integer v) { this.clicksA = v; }
  public Integer getClicksB() { return clicksB; }
  public void setClicksB(Integer v) { this.clicksB = v; }
  public String getStartedAt() { return startedAt; }
  public void setStartedAt(String v) { this.startedAt = v; }
  public Integer getUsedCount() { return usedCount; }
  public void setUsedCount(Integer v) { this.usedCount = v; }

  public String getBrandProfileId() { return brandProfileId; }
  public void setBrandProfileId(String v) { this.brandProfileId = v; }
  public String getTournamentId() { return tournamentId; }
  public void setTournamentId(String v) { this.tournamentId = v; }
  public String getProductName() { return productName; }
  public void setProductName(String v) { this.productName = v; }
  public Integer getRoundIndex() { return roundIndex; }
  public void setRoundIndex(Integer v) { this.roundIndex = v; }
  public String getAxis() { return axis; }
  public void setAxis(String v) { this.axis = v; }
  public String getHypothesis() { return hypothesis; }
  public void setHypothesis(String v) { this.hypothesis = v; }
  public String getResult() { return result; }
  public void setResult(String v) { this.result = v; }
  public Double getCtrA() { return ctrA; }
  public void setCtrA(Double v) { this.ctrA = v; }
  public Double getCtrB() { return ctrB; }
  public void setCtrB(Double v) { this.ctrB = v; }
  public Double getConfidence() { return confidence; }
  public void setConfidence(Double v) { this.confidence = v; }
  public Integer getImpressionShortfall() { return impressionShortfall; }
  public void setImpressionShortfall(Integer v) { this.impressionShortfall = v; }
  public Double getSpend() { return spend; }
  public void setSpend(Double v) { this.spend = v; }
  public String getSentence() { return sentence; }
  public void setSentence(String v) { this.sentence = v; }
  public String getStatus() { return status; }
  public void setStatus(String v) { this.status = v; }
  public String getArchiveReason() { return archiveReason; }
  public void setArchiveReason(String v) { this.archiveReason = v; }
  public String getDecidedBy() { return decidedBy; }
  public void setDecidedBy(String v) { this.decidedBy = v; }
  public String getDecidedAt() { return decidedAt; }
  public void setDecidedAt(String v) { this.decidedAt = v; }
  public String getSentenceEditedBy() { return sentenceEditedBy; }
  public void setSentenceEditedBy(String v) { this.sentenceEditedBy = v; }
  public String getSentenceEditedAt() { return sentenceEditedAt; }
  public void setSentenceEditedAt(String v) { this.sentenceEditedAt = v; }
  public String getCreatedAt() { return createdAt; }
  public void setCreatedAt(String v) { this.createdAt = v; }
}
