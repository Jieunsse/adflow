package ai.adflow.api.plan;

import ai.adflow.api.learning.Learning;
import ai.adflow.api.learning.LearningRepository;
import ai.adflow.api.learning.Learnings;
import ai.adflow.api.tournament.TourRound;
import ai.adflow.api.tournament.Tournament;
import ai.adflow.api.tournament.TournamentRepository;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

/**
 * 월간 계획 12-2 의 "지난달 요약"과 초안 (기능명세 12). 요약 숫자는 실험이 쓴 광고비와 끝낸 실험 수다.
 * shortcut: 성과 리포트(기능 6)의 계정 전체 광고비와 다를 수 있다. 리포트도 서버에서 만들게 되면 한 곳으로 합친다.
 */
@Service
public class PlanSummaries {

  private static final ZoneId KST = ZoneId.of("Asia/Seoul");
  private static final int TOP = 3;

  /** 배운 것 한 줄. 문장마다 근거 실험으로 갈 수 있게 실험 id 를 싣는다. */
  public record LearningLine(String id, String tournamentId, String sentence) {}

  /** 계획 묶음 한 칸 — MonthlyPlan.bundles JSON 과 같은 모양이다. */
  public record DraftBundle(String goal, String product, String axes, long budget) {}

  public record Summary(
      String month, double spend, int finishedExperiments, List<LearningLine> learnings, List<DraftBundle> draftBundles) {}

  private final TournamentRepository tournaments;
  private final LearningRepository learnings;

  public PlanSummaries(TournamentRepository tournaments, LearningRepository learnings) {
    this.tournaments = tournaments;
    this.learnings = learnings;
  }

  /** planMonth 의 지난달을 요약한다. */
  public Summary forPlanMonth(String workspaceId, String brandId, YearMonth planMonth) {
    YearMonth prev = planMonth.minusMonths(1);
    double spend = 0;
    for (Tournament t : tournaments.findByOwnerKeyAndBrandProfileIdOrderByCreatedAtDesc(workspaceId, brandId)) {
      for (TourRound r : t.getRounds()) spend += roundSpendIn(r, prev);
    }

    List<Learning> ofMonth =
        learnings.findByOwnerKeyAndBrandProfileIdOrderByCreatedAtDesc(workspaceId, brandId).stream()
            .filter(l -> l.getCreatedAt() != null && YearMonth.from(Instant.parse(l.getCreatedAt()).atZone(KST)).equals(prev))
            .toList();
    List<Learning> top =
        ofMonth.stream()
            .filter(l -> Learnings.CONFIRMED.equals(l.getStatus()))
            .sorted(Comparator.comparingDouble(PlanSummaries::gap).reversed())
            .limit(TOP)
            .toList();
    return new Summary(
        prev.toString(),
        spend,
        ofMonth.size(),
        top.stream().map(l -> new LearningLine(l.getId(), l.getTournamentId(), l.getSentence())).toList(),
        draft(top));
  }

  /** 이긴 소재가 있는 배운 것마다 "다음 요소"를 시험하는 묶음을 하나씩 만든다. 예산은 사람이 적는다. */
  static List<DraftBundle> draft(List<Learning> top) {
    Map<String, DraftBundle> byKey = new LinkedHashMap<>();
    for (Learning l : top) {
      if (!Learnings.CHALLENGER_WON.equals(l.getResult()) || l.getAxis() == null) continue;
      String axes = "headline".equals(l.getAxis()) ? "카피" : "헤드라인";
      String product = l.getProductName() == null ? "" : l.getProductName();
      byKey.putIfAbsent(product + "|" + axes, new DraftBundle("클릭률 높이기", product, axes, 0));
    }
    return new ArrayList<>(byKey.values());
  }

  /** 두 소재의 클릭률 차이 — 정책서 16.3 "차이가 큰 순서". */
  static double gap(Learning l) {
    if (l.getCtrA() == null || l.getCtrB() == null) return 0;
    return Math.abs(l.getCtrB() - l.getCtrA());
  }

  private static double roundSpendIn(TourRound r, YearMonth month) {
    if (r.getLaunchedAt() == null || !YearMonth.from(Instant.parse(r.getLaunchedAt()).atZone(KST)).equals(month)) return 0;
    if (r.getSpendToDate() != null) return r.getSpendToDate();
    return r.getAdKpis() == null ? 0 : r.getAdKpis().stream().mapToDouble(k -> k.getSpend() == null ? 0 : k.getSpend()).sum();
  }
}
