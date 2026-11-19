package ai.adflow.api.store.sop;

import static org.assertj.core.api.Assertions.assertThat;

import ai.adflow.api.store.sop.BrandRuleChecker.Content;
import ai.adflow.api.store.sop.BrandRuleChecker.Result;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 브랜드 규칙 검사 (정책서 7.1). 글자 그대로 확인할 수 있는 규칙만 막는다. */
class BrandRuleCheckerTest {

  private static JsonNode policy(String json) {
    return new ObjectMapper().readTree(json);
  }

  @Test
  void 금지어는_띄어쓰기와_대소문자를_무시하고_원문_위치를_돌려준다() {
    JsonNode p = policy("[{\"type\":\"prohibited_words\",\"data\":{\"words\":[\"Best\"]}}]");
    Result r = BrandRuleChecker.check(p, new Content("지금 B e s t 세럼", "본문", null));
    assertThat(r.blocks()).isEqualTo(1);
    var v = r.violations().get(0);
    assertThat(v.field()).isEqualTo("headline");
    assertThat("지금 B e s t 세럼".substring(v.start(), v.end())).isEqualTo("B e s t");
  }

  @Test
  void 글자_수는_정책서_한도와_브랜드_규칙_중_짧은_쪽을_따른다() {
    JsonNode p = policy("[{\"type\":\"length_limits\",\"data\":{\"headline\":10}}]");
    Result r = BrandRuleChecker.check(p, new Content("가".repeat(12), "본문", null));
    assertThat(r.violations().get(0).message()).isEqualTo("헤드라인이 12자예요. 10자 이하로 줄여 주세요.");
    // 규칙이 없어도 정책서 한도(25자)는 지킨다.
    assertThat(BrandRuleChecker.check(null, new Content("가".repeat(26), "본문", null)).blocks()).isEqualTo(1);
    assertThat(BrandRuleChecker.check(null, new Content("가".repeat(25), "본문", null)).blocks()).isZero();
  }

  @Test
  void 필수_문구와_해시태그와_버튼_제한() {
    JsonNode p =
        policy(
            "[{\"type\":\"required_phrases\",\"data\":{\"phrases\":[\"광고\"]}},"
                + "{\"type\":\"required_hashtags\",\"data\":{\"hashtags\":[\"#그린루틴\"]}},"
                + "{\"type\":\"cta_restrictions\",\"data\":{\"blacklist\":[\"지금 구매하기\"]}}]");
    Result bad = BrandRuleChecker.check(p, new Content("제목", "본문", "지금 구매하기"));
    assertThat(bad.violations()).extracting(v -> v.rule()).containsExactly("필수 문구", "필수 해시태그", "행동 유도 버튼 제한");
    Result ok = BrandRuleChecker.check(p, new Content("제목", "광고 본문 #그린루틴", "더 알아보기"));
    assertThat(ok.violations()).isEmpty();
  }

  @Test
  void 서술형_규칙은_막지_않고_직접_확인하라는_경고만_낸다() {
    JsonNode p = policy("[{\"type\":\"competitor_policy\",\"data\":{\"text\":\"경쟁사 이름을 쓰지 않아요\"}}]");
    Result r = BrandRuleChecker.check(p, new Content("제목", "본문", null));
    assertThat(r.blocks()).isZero();
    assertThat(r.warns()).isEqualTo(1);
  }
}
