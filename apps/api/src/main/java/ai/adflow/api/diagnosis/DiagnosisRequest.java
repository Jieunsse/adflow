package ai.adflow.api.diagnosis;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * 첫 화면의 무료 진단 신청 한 건 (Landing-adflow.md 6절). 알림 메일이 실패해도 신청이 사라지지 않게 먼저 저장한다.
 * 고객사 등록은 대표가 알림을 보고 손으로 한다.
 */
@Entity
@Table(name = "diagnosis_requests")
public class DiagnosisRequest {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(nullable = false) private String name;
  @Column(nullable = false) private String phone;
  @Column(nullable = false) private String brand;
  @Column(nullable = false) private String email;

  /** under100 · 100to300 · 300to1000 · over1000 (만 원) */
  @Column(name = "monthly_spend", nullable = false)
  private String monthlySpend;

  @Column(name = "ran_meta_ads", nullable = false)
  private boolean ranMetaAds;

  @Column(length = 2000) private String message;

  @Column(name = "utm_source") private String utmSource;
  @Column(name = "utm_medium") private String utmMedium;
  @Column(name = "utm_campaign") private String utmCampaign;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  protected DiagnosisRequest() {}

  DiagnosisRequest(
      String name, String phone, String brand, String email, String monthlySpend, boolean ranMetaAds,
      String message, String utmSource, String utmMedium, String utmCampaign, Instant createdAt) {
    this.name = name;
    this.phone = phone;
    this.brand = brand;
    this.email = email;
    this.monthlySpend = monthlySpend;
    this.ranMetaAds = ranMetaAds;
    this.message = message;
    this.utmSource = utmSource;
    this.utmMedium = utmMedium;
    this.utmCampaign = utmCampaign;
    this.createdAt = createdAt;
  }

  public Long getId() { return id; }
}
