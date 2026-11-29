package ai.adflow.api.history;

import ai.adflow.api.internal.NextInternalClient;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * 지난 광고에서 첫 실험의 가설 후보를 만든다 (기능 9). Gemini 는 챌린저 카피와 같이 Next 쪽에 있다 —
 * 프롬프트를 두 곳에 두지 않으려고 같은 다리(NextInternalClient)를 쓴다. 테스트는 이 클래스를 바꿔 끼운다.
 */
@Component
public class HypothesisSuggester {

  /** element: headline · primary_text (실험 만들기의 "바꿀 요소" 값과 같다). */
  public record Candidate(String element, String hypothesis) {}

  static final int MAX = 3;
  static final int MAX_LEN = 200;

  private final NextInternalClient next;

  public HypothesisSuggester(NextInternalClient next) {
    this.next = next;
  }

  /** AI 가 안 되면 빈 목록이다. 후보가 없다고 가져오기가 실패하면 안 된다. */
  public List<Candidate> suggest(List<PastAd> ads) {
    if (ads.isEmpty() || !next.configured()) return List.of();
    try {
      List<Map<String, Object>> rows = new ArrayList<>();
      for (PastAd a : ads.stream().limit(30).toList()) {
        rows.add(
            Map.of(
                "headline", nz(a.getHeadline()),
                "primaryText", nz(a.getPrimaryText()),
                "ctr", a.getCtr() == null ? 0 : a.getCtr(),
                "spend", a.getSpend() == null ? 0 : a.getSpend()));
      }
      JsonNode res = next.post("/api/internal/history/hypotheses", Map.of("ads", rows));
      return clean(res.get("candidates"));
    } catch (RuntimeException e) {
      return List.of();
    }
  }

  /** AI 응답을 믿지 않는다 — 요소는 두 값만, 문장은 200자까지, 3개까지. */
  static List<Candidate> clean(JsonNode arr) {
    List<Candidate> out = new ArrayList<>();
    if (arr == null || !arr.isArray()) return out;
    for (JsonNode n : arr) {
      String text = n.path("hypothesis").asString("").trim();
      if (text.isEmpty() || out.size() >= MAX) continue;
      String element = "primary_text".equals(n.path("element").asString("")) ? "primary_text" : "headline";
      out.add(new Candidate(element, text.length() > MAX_LEN ? text.substring(0, MAX_LEN) : text));
    }
    return out;
  }

  private static String nz(String s) {
    return s == null ? "" : s;
  }
}
