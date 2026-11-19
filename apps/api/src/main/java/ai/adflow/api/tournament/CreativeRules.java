package ai.adflow.api.tournament;

import ai.adflow.api.store.brand.BrandProfileRepository;
import ai.adflow.api.store.sop.BrandRuleChecker;
import java.util.Map;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.JsonNodeFactory;

/**
 * 도전 소재의 브랜드 규칙 검사. 소재 화면과 게재 전 검사가 이 함수 하나를 쓴다 (기능 2·7).
 *
 * <p>규칙은 브랜드 프로필의 policy 다. 실험을 만들 때 복사해 둔 금지어(prohibitedWords)도 함께 본다.
 *
 * <p>shortcut: 검사 대상은 도전 소재뿐이다. 기준 소재는 이미 게재됐거나 고객이 준 것이라 이 화면에서 고칠 수 없다.
 */
@Component
public class CreativeRules {

  // 행동 유도 버튼 이름 — 브랜드 규칙의 "쓰면 안 되는 버튼"과 비교한다.
  private static final Map<String, String> CTA_LABEL =
      Map.of(
          "LEARN_MORE", "더 알아보기",
          "SHOP_NOW", "지금 구매하기",
          "SIGN_UP", "가입하기",
          "BOOK_TRAVEL", "예약하기",
          "CONTACT_US", "문의하기",
          "DOWNLOAD", "다운로드",
          "MESSAGE_PAGE", "메시지 보내기");

  private final BrandProfileRepository profiles;

  public CreativeRules(BrandProfileRepository profiles) {
    this.profiles = profiles;
  }

  public BrandRuleChecker.Result check(Tournament t, String headline, String primaryText) {
    JsonNode policy =
        profiles
            .findById(t.getBrandProfileId())
            .filter(b -> t.getOwnerKey().equals(b.getOwnerKey()))
            .map(b -> b.getPolicy())
            .orElse(null);
    if (t.getProhibitedWords() != null && !t.getProhibitedWords().isEmpty()) {
      var f = JsonNodeFactory.instance;
      var words = f.arrayNode();
      t.getProhibitedWords().forEach(words::add);
      var section = f.objectNode();
      section.put("type", "prohibited_words");
      section.putObject("data").set("words", words);
      var all = f.arrayNode();
      if (policy != null && policy.isArray()) policy.forEach(all::add);
      all.add(section);
      policy = all;
    }
    String cta = t.getDelivery() == null ? null : CTA_LABEL.get(t.getDelivery().getCtaType());
    return BrandRuleChecker.check(policy, new BrandRuleChecker.Content(headline, primaryText, cta));
  }

  public BrandRuleChecker.Result check(Tournament t) {
    Tournament.Variant v = t.getPendingChallenger();
    return check(t, v == null ? null : v.getHeadline(), v == null ? null : v.getPrimaryText());
  }
}
