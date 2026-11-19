package ai.adflow.api.store.sop;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import tools.jackson.databind.JsonNode;

/**
 * 브랜드 규칙 검사 (정책서 7.1). 소재 화면과 게재 전 검사가 같은 함수를 쓴다.
 *
 * <p>규칙 데이터는 브랜드 프로필의 policy(SopSection[])다. 글자 그대로 확인할 수 있는 규칙(금지어·필수
 * 문구·필수 해시태그·글자 수·해시태그 개수·행동 유도 버튼)만 "막기"로 검사한다. 서술형 규칙은 AI 가 읽어야
 * 해서 1차에서는 "직접 확인" 경고만 낸다.
 *
 * <p>shortcut: 서술형 규칙의 AI 검사와 "확인했어요" 기록은 하지 않는다. 경고는 요청을 막지 않는다. AI 검사를
 * 붙일 때 같이 만든다.
 */
public final class BrandRuleChecker {

  public static final String BLOCK = "block";
  public static final String WARN = "warn";

  public static final int HEADLINE_MAX = 25; // 정책서 10.2
  public static final int PRIMARY_MAX = 200;

  /** field: headline · primary_text · cta. start·end 는 원문 글자 위치(끝은 포함 안 함), 위치를 못 짚으면 null. */
  public record Violation(String rule, String severity, String field, Integer start, Integer end, String message) {}

  public record Content(String headline, String primaryText, String ctaLabel) {}

  public record Result(List<Violation> violations) {
    public long blocks() {
      return violations.stream().filter(v -> BLOCK.equals(v.severity())).count();
    }

    public long warns() {
      return violations.stream().filter(v -> WARN.equals(v.severity())).count();
    }
  }

  private static final List<String> FREE_TEXT = List.of("competitor_policy", "pricing_rules", "industry_regulations");

  private BrandRuleChecker() {}

  /** 글자 수는 공백을 포함해 세고, 이모지 하나도 1자다 (정책서 0.4). */
  public static int length(String s) {
    return s == null ? 0 : s.codePointCount(0, s.length());
  }

  public static Result check(JsonNode policy, Content c) {
    List<Violation> out = new ArrayList<>();
    String headline = nz(c.headline());
    String body = nz(c.primaryText());

    // 글자 수 한도는 정책서 10.2 가 먼저다. 브랜드 규칙이 더 짧게 정하면 그것을 따른다.
    int headlineMax = HEADLINE_MAX;
    int bodyMax = PRIMARY_MAX;
    Integer tagMax = null;
    if (policy != null && policy.isArray()) {
      for (JsonNode s : policy) {
        if ("length_limits".equals(s.path("type").asString(""))) {
          headlineMax = Math.min(headlineMax, intOr(s.path("data").get("headline"), headlineMax));
          bodyMax = Math.min(bodyMax, intOr(s.path("data").get("body"), bodyMax));
          tagMax = s.path("data").hasNonNull("hashtagCount") ? s.path("data").get("hashtagCount").asInt() : null;
        }
      }
    }
    if (length(headline) > headlineMax) {
      out.add(block("글자 수 제한", "headline", null, null, "헤드라인이 " + length(headline) + "자예요. " + headlineMax + "자 이하로 줄여 주세요."));
    }
    if (length(body) > bodyMax) {
      out.add(block("글자 수 제한", "primary_text", null, null, "본문이 " + length(body) + "자예요. " + bodyMax + "자 이하로 줄여 주세요."));
    }
    int tags = hashtags(body).size();
    if (tagMax != null && tags > tagMax) {
      out.add(block("해시태그 개수", "primary_text", null, null, "해시태그가 " + tags + "개예요. " + tagMax + "개 이하로 줄여 주세요."));
    }

    boolean freeText = false;
    if (policy != null && policy.isArray()) {
      for (JsonNode s : policy) {
        String type = s.path("type").asString("");
        JsonNode data = s.path("data");
        switch (type) {
          case "prohibited_words" -> {
            for (JsonNode w : data.path("words")) {
              findWord(out, "headline", headline, w.asString(""));
              findWord(out, "primary_text", body, w.asString(""));
            }
          }
          case "required_phrases" -> {
            for (JsonNode p : data.path("phrases")) {
              String phrase = p.asString("").trim();
              if (!phrase.isEmpty() && !squash(headline + body).contains(squash(phrase))) {
                out.add(block("필수 문구", "primary_text", null, null, "'" + phrase + "' 문구가 없어요. 본문에 넣어 주세요."));
              }
            }
          }
          case "required_hashtags" -> {
            List<String> have = hashtags(body).stream().map(h -> h.toLowerCase(Locale.ROOT)).toList();
            for (JsonNode h : data.path("hashtags")) {
              for (String tag : h.asString("").trim().split("\\s+")) {
                if (tag.isEmpty()) continue;
                String want = (tag.startsWith("#") ? tag : "#" + tag).toLowerCase(Locale.ROOT);
                if (!have.contains(want)) {
                  out.add(block("필수 해시태그", "primary_text", null, null, "'" + want + "' 해시태그가 없어요. 본문 끝에 넣어 주세요."));
                }
              }
            }
          }
          case "cta_restrictions" -> {
            String cta = squash(nz(c.ctaLabel()));
            for (JsonNode b : data.path("blacklist")) {
              String banned = b.asString("").trim();
              if (!banned.isEmpty() && !cta.isEmpty() && cta.equals(squash(banned))) {
                out.add(block("행동 유도 버튼 제한", "cta", null, null, "'" + banned + "' 버튼은 쓸 수 없어요. 다른 버튼으로 바꿔 주세요."));
              }
            }
          }
          default -> {
            if (FREE_TEXT.contains(type) && !data.path("text").asString("").isBlank()) freeText = true;
          }
        }
      }
    }
    if (freeText) {
      out.add(new Violation("서술형 규칙", WARN, null, null, null, "서술형 규칙은 자동으로 검사하지 못해요. 규칙을 직접 확인해 주세요."));
    }
    return new Result(out);
  }

  /** 띄어쓰기와 영문 대소문자를 무시하고 글자 그대로 찾는다. 원문 위치로 되돌려 밑줄 구간을 낸다. */
  private static void findWord(List<Violation> out, String field, String text, String word) {
    String needle = squash(word);
    if (needle.isEmpty() || text.isEmpty()) return;
    StringBuilder hay = new StringBuilder();
    List<Integer> at = new ArrayList<>(); // 정리한 글자 하나가 원문 몇 번째 글자였는지
    for (int i = 0; i < text.length(); i++) {
      if (!Character.isWhitespace(text.charAt(i))) {
        hay.append(Character.toLowerCase(text.charAt(i)));
        at.add(i);
      }
    }
    int pos = hay.indexOf(needle);
    if (pos < 0) return;
    int start = at.get(pos);
    int end = at.get(pos + needle.length() - 1) + 1;
    out.add(block("금지어", field, start, end, "'" + word.trim() + "' 말은 쓰면 안 돼요. 다른 말로 바꿔 주세요."));
  }

  static List<String> hashtags(String text) {
    List<String> out = new ArrayList<>();
    java.util.regex.Matcher m = java.util.regex.Pattern.compile("#[^\\s#]+").matcher(text);
    while (m.find()) out.add(m.group());
    return out;
  }

  private static String squash(String s) {
    return s.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
  }

  private static Violation block(String rule, String field, Integer start, Integer end, String message) {
    return new Violation(rule, BLOCK, field, start, end, message);
  }

  private static int intOr(JsonNode n, int fallback) {
    return n != null && n.isNumber() && n.asInt() > 0 ? n.asInt() : fallback;
  }

  private static String nz(String s) {
    return s == null ? "" : s;
  }
}
