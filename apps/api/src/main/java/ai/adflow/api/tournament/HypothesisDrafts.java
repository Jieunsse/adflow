package ai.adflow.api.tournament;

import ai.adflow.api.internal.NextInternalClient;
import ai.adflow.api.learning.Learning;
import ai.adflow.api.learning.LearningRepository;
import ai.adflow.api.learning.Learnings;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;

/**
 * 가설 초안 3개 (기능 1, 정책서 9.3). 사람이 확정한 배운 것과 브랜드 정보를 근거로 Gemini 가 쓴다. Gemini 호출은
 * 챌린저 카피와 같은 길(Next 내부 호출)을 쓴다.
 *
 * <p>근거는 AI 가 말하는 대로 믿지 않는다. 초안이 가리킨 배운 것 번호가 실제 확정 기록에 있을 때만 그 기록을
 * 근거로 달고, 아니면 "근거 없음, 새로 시도"로 둔다.
 */
@Service
public class HypothesisDrafts {

  static final String NO_BASIS = "근거 없음, 새로 시도";
  static final int MIN_LEN = 10;
  static final int MAX_LEN = 120;
  static final List<String> ELEMENTS = List.of("headline", "primary_text", "image", "cta");
  private static final int MAX_LEARNINGS = 8;

  public record Draft(String statement, String basis, String learningId, String element) {}

  public record Input(
      String brandProfileId, String productName, String objective, String element,
      String brandDescription, String productDescription) {}

  private final NextInternalClient next;
  private final LearningRepository learnings;
  private final Learnings learningUse;

  public HypothesisDrafts(NextInternalClient next, LearningRepository learnings, Learnings learningUse) {
    this.learningUse = learningUse;
    this.next = next;
    this.learnings = learnings;
  }

  public List<Draft> draft(String workspaceId, Input in) {
    List<Learning> confirmed =
        learnings.findByOwnerKeyAndBrandProfileIdOrderByCreatedAtDesc(workspaceId, in.brandProfileId()).stream()
            .filter(l -> Learnings.CONFIRMED.equals(l.getStatus()) && l.getSentence() != null)
            .limit(MAX_LEARNINGS)
            .toList();

    List<Map<String, Object>> known = new ArrayList<>();
    for (Learning l : confirmed) known.add(Map.of("id", l.getId(), "sentence", l.getSentence()));

    Map<String, Object> body = new HashMap<>();
    body.put("brandDescription", clip(in.brandDescription(), 1000));
    body.put("productName", clip(in.productName(), 200));
    body.put("productDescription", clip(in.productDescription(), 1000));
    body.put("objective", in.objective());
    body.put("element", in.element());
    body.put("learnings", known);

    JsonNode res;
    try {
      res = next.post("/api/internal/experiments/hypotheses", body);
    } catch (RuntimeException e) {
      throw new ResponseStatusException(
          HttpStatus.BAD_GATEWAY, "가설 초안을 만들지 못했어요. 잠시 뒤 다시 하거나 직접 적어 주세요.");
    }
    List<Draft> out = parse(res, confirmed);
    if (out.isEmpty()) {
      throw new ResponseStatusException(
          HttpStatus.BAD_GATEWAY, "가설 초안을 만들지 못했어요. 잠시 뒤 다시 하거나 직접 적어 주세요.");
    }
    // 초안이 근거로 단 배운 것만 "쓰인 횟수"를 올린다.
    learningUse.markUsed(out.stream().map(Draft::learningId).filter(java.util.Objects::nonNull).distinct().toList());
    return out;
  }

  /** 길이 10~120자인 초안만, 최대 3개. 근거는 실제 확정 기록일 때만 단다. */
  static List<Draft> parse(JsonNode res, List<Learning> confirmed) {
    List<Draft> out = new ArrayList<>();
    JsonNode arr = res == null ? null : res.get("drafts");
    if (arr == null || !arr.isArray()) return out;
    for (JsonNode n : arr) {
      String statement = n.path("statement").asString("").trim();
      if (statement.length() < MIN_LEN || statement.length() > MAX_LEN) continue;
      String id = n.path("learningId").asString("");
      Learning basis = confirmed.stream().filter(l -> l.getId().equals(id)).findFirst().orElse(null);
      String element = n.path("element").asString("");
      out.add(new Draft(statement, basis == null ? NO_BASIS : "배운 것: " + clip(basis.getSentence(), 60),
          basis == null ? null : id, ELEMENTS.contains(element) ? element : null));
      if (out.size() == 3) break;
    }
    return out;
  }

  private static String clip(String s, int max) {
    if (s == null) return "";
    String t = s.trim();
    return t.length() <= max ? t : t.substring(0, max);
  }
}
