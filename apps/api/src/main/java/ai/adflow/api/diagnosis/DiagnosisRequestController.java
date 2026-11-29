package ai.adflow.api.diagnosis;

import ai.adflow.api.account.Mailer;
import java.time.Clock;
import java.util.Map;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * 무료 진단 신청 받기 (Landing-adflow.md 6절). 로그인 전 화면이 Next 서버를 거쳐 부른다 — /internal/** 라 내부 시크릿으로
 * 지킨다. 저장한 뒤 대표에게 알림 메일만 보낸다(자동 고객사 등록은 1차에서 뺐다).
 */
@RestController
public class DiagnosisRequestController {

  public record Request(
      String name, String phone, String brand, String email, String monthlySpend, Boolean ranMetaAds,
      String message, Boolean agreePrivacy, String utmSource, String utmMedium, String utmCampaign) {}

  static final Map<String, String> SPEND = Map.of(
      "under100", "100만 원 미만",
      "100to300", "100~300만 원",
      "300to1000", "300~1,000만 원",
      "over1000", "1,000만 원 이상");

  private static final Set<String> SPEND_KEYS = SPEND.keySet();
  private static final Logger log = LoggerFactory.getLogger(DiagnosisRequestController.class);

  private final DiagnosisRequestRepository requests;
  private final Mailer mailer;
  private final Clock clock;
  private final String owner;

  public DiagnosisRequestController(
      DiagnosisRequestRepository requests, Mailer mailer, Clock clock, @Value("${app.mail.owner:}") String owner) {
    this.requests = requests;
    this.mailer = mailer;
    this.clock = clock;
    this.owner = owner;
  }

  @PostMapping("/internal/diagnosis-requests")
  public Map<String, Boolean> create(@RequestBody Request b) {
    String name = required(b.name(), 50, "이름을 적어 주세요.");
    String phone = required(b.phone(), 20, "연락처를 적어 주세요.").replaceAll("[^0-9]", "");
    if (!phone.matches("01\\d{8,9}")) throw bad("휴대폰 번호를 확인해 주세요. 예: 010-1234-5678");
    String brand = required(b.brand(), 100, "브랜드 이름을 적어 주세요.");
    String email = required(b.email(), 200, "이메일을 적어 주세요.").toLowerCase();
    if (!email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) throw bad("이메일 주소를 확인해 주세요.");
    if (b.monthlySpend() == null || !SPEND_KEYS.contains(b.monthlySpend())) throw bad("월 광고비를 골라 주세요.");
    if (b.ranMetaAds() == null) throw bad("Meta 광고를 해 본 적이 있는지 골라 주세요.");
    if (!Boolean.TRUE.equals(b.agreePrivacy())) throw bad("개인정보 수집에 동의해야 신청할 수 있어요.");
    String message = optional(b.message(), 2000);

    DiagnosisRequest saved = requests.save(new DiagnosisRequest(
        name, phone, brand, email, b.monthlySpend(), b.ranMetaAds(), message,
        optional(b.utmSource(), 100), optional(b.utmMedium(), 100), optional(b.utmCampaign(), 100),
        clock.instant()));

    notifyOwner(saved.getId(), name, phone, brand, email, b.monthlySpend(), b.ranMetaAds(), message, b.utmSource());
    return Map.of("ok", true);
  }

  // 메일이 실패해도 신청은 이미 저장됐다 — 신청자에게 실패를 보여 주면 같은 신청을 또 넣는다.
  private void notifyOwner(
      Long id, String name, String phone, String brand, String email, String spend, boolean ranMeta,
      String message, String utmSource) {
    if (owner == null || owner.isBlank()) {
      log.info("[진단 신청 #{}] 알림 받을 주소(ADFLOW_OWNER_EMAIL)가 없어 메일을 보내지 않았어요. {} / {}", id, brand, phone);
      return;
    }
    String text = "새 무료 진단 신청이 들어왔어요.\n\n"
        + "이름: " + name + "\n연락처: " + phone + "\n브랜드: " + brand + "\n이메일: " + email
        + "\n월 광고비: " + SPEND.get(spend) + "\nMeta 광고 경험: " + (ranMeta ? "있어요" : "없어요")
        + "\n들어온 경로: " + (utmSource == null || utmSource.isBlank() ? "알 수 없음" : utmSource)
        + "\n\n하고 싶은 말:\n" + (message == null ? "(없음)" : message)
        + "\n\n확인하고 고객사 목록에 \"문의\"로 등록해 주세요.";
    try {
      mailer.send(owner, "[AdFlow] 무료 진단 신청 — " + brand, text);
    } catch (RuntimeException e) {
      log.error("[진단 신청 #{}] 알림 메일을 보내지 못했어요.", id, e);
    }
  }

  private static String required(String v, int max, String message) {
    String s = v == null ? "" : v.strip();
    if (s.isEmpty()) throw bad(message);
    if (s.length() > max) throw bad("입력이 너무 길어요. " + max + "자 안으로 줄여 주세요.");
    return s;
  }

  private static String optional(String v, int max) {
    if (v == null || v.isBlank()) return null;
    String s = v.strip();
    return s.length() > max ? s.substring(0, max) : s;
  }

  private static ResponseStatusException bad(String message) {
    return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
  }
}
