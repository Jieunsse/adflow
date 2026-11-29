package ai.adflow.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import ai.adflow.api.internal.NextInternalClient;
import ai.adflow.api.learning.Learning;
import ai.adflow.api.learning.LearningRepository;
import ai.adflow.api.learning.Learnings;
import ai.adflow.api.plan.MonthlyPlan;
import ai.adflow.api.plan.MonthlyPlanRepository;
import ai.adflow.api.security.Role;
import ai.adflow.api.workspace.Member;
import ai.adflow.api.workspace.MemberRepository;
import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

/** 실험 모델 (기능 1, 정책서 9.5·9.6·11.4) — 상태 전이, 계획 묶음 읽기·검사, 가설 초안, 판정 불가 제안. */
@SpringBootTest
@ActiveProfiles("test")
class ExperimentModelTest {

  private static final ObjectMapper JSON = new ObjectMapper();

  @Autowired private ExperimentPlans plans;
  @Autowired private MonthlyPlanRepository planRepo;
  @Autowired private MemberRepository members;
  @Autowired private TournamentRepository tournaments;
  @Autowired private LearningRepository learnings;
  @Autowired private Learnings learningUse;

  @Test
  void 상태는_정책서_표에_있는_길로만_바뀐다() {
    assertThat(ExperimentStates.canMove("creative_prep", "in_review")).isTrue();
    assertThat(ExperimentStates.canMove("in_review", "creative_prep")).isTrue();
    assertThat(ExperimentStates.canMove("awaiting_approval", "rejected")).isTrue();
    assertThat(ExperimentStates.canMove("undecidable", "running")).isTrue();
    assertThat(ExperimentStates.canMove("creative_prep", "running")).isFalse();
    assertThat(ExperimentStates.canMove("decided", "running")).isFalse(); // 마지막 상태
    assertThat(ExperimentStates.canMove("cancelled", "creative_prep")).isFalse();
    assertThatThrownBy(() -> ExperimentStates.require("in_review", "running"))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void 화면에_내보내는_상태는_게재_요청을_따라간다() {
    assertThat(ExperimentStates.shown("creative_prep", "pending")).isEqualTo("awaiting_approval");
    assertThat(ExperimentStates.shown("awaiting_approval", "rejected")).isEqualTo("rejected");
    assertThat(ExperimentStates.shown("awaiting_approval", null)).isEqualTo("creative_prep");
    assertThat(ExperimentStates.shown("in_review", null)).isEqualTo("in_review");
    assertThat(ExperimentStates.shown("running", null)).isEqualTo("running");
    assertThat(ExperimentStates.shown(null, "pending")).isNull(); // 예전 실험
  }

  private void clientAndPlan(String ws, String brand, long cap, String bundles) {
    Member client = new Member("client@" + brand + ".com", ws, Role.CLIENT, Instant.now());
    client.setBrandProfileId(brand);
    members.save(client);
    MonthlyPlan p = new MonthlyPlan();
    String month = YearMonth.now(ZoneId.of("Asia/Seoul")).toString();
    p.setId(MonthlyPlanRepository.idOf(brand, month));
    p.setOwnerKey(ws);
    p.setUpdatedAt(Instant.now());
    p.setBrandProfileId(brand);
    p.setMonth(month);
    p.setStatus(MonthlyPlan.APPROVED);
    p.setBudgetCap(cap);
    p.setBundles(bundles);
    planRepo.save(p);
  }

  private Tournament experiment(String ws, String id, String brand, int bundle, String state) {
    Tournament.Variant v = new Tournament.Variant();
    v.setHeadline("h");
    v.setPrimaryText("p");
    Tournament t = new Tournament();
    t.setId(id);
    t.setOwnerKey(ws);
    t.setUpdatedAt(Instant.now());
    t.setBrandProfileId(brand);
    t.setProductId("p");
    t.setProductName("세럼");
    t.setTone("warm");
    t.setObjective("traffic");
    t.setDailyBudget(30000.0);
    t.setChampion(v);
    t.setChampionCtr(1.5);
    t.setAxisCursor(0);
    t.setSpentBudget(0.0);
    t.setStatus("running");
    t.setCreatedAt("2026-07-01T00:00:00Z");
    t.setPlanMonth(YearMonth.now(ZoneId.of("Asia/Seoul")).toString());
    t.setBundleIndex(bundle);
    t.setExperimentDays(7);
    t.setExperimentState(state);
    t.setRounds(new ArrayList<>());
    return tournaments.saveAndFlush(t);
  }

  @Test
  void 이번_달_묶음_목록은_남은_예산을_계산한다_취소한_실험은_빼고() {
    String ws = "ws_ex1";
    clientAndPlan(ws, "bp_ex1", 1_000_000,
        "[{\"goal\":\"사이트 방문 유도\",\"product\":\"세럼\",\"axes\":\"헤드라인\",\"budget\":600000},"
            + "{\"goal\":\"브랜드 인지도\",\"product\":\"크림\",\"axes\":\"\",\"budget\":300000}]");
    experiment(ws, "t_ex1a", "bp_ex1", 0, "creative_prep"); // 3만 × 7일 = 21만
    experiment(ws, "t_ex1b", "bp_ex1", 0, "cancelled");

    ExperimentPlans.View view = plans.view(ws, "bp_ex1");
    assertThat(view.approved()).isTrue();
    assertThat(view.bundles()).hasSize(2);
    assertThat(view.bundles().get(0).used()).isEqualTo(210_000);
    assertThat(view.bundles().get(0).remaining()).isEqualTo(390_000);
    assertThat(view.bundles().get(1).remaining()).isEqualTo(300_000);
    assertThat(view.monthRemaining()).isEqualTo(790_000);
  }

  @Test
  void 계획에_없는_상품이나_목표로는_저장할_수_없다() {
    String ws = "ws_ex2";
    clientAndPlan(ws, "bp_ex2", 500_000,
        "[{\"goal\":\"사이트 방문 유도\",\"product\":\"세럼\",\"axes\":\"\",\"budget\":500000}]");

    assertThat(plans.check(ws, "bp_ex2", "traffic", "세럼", null).bundleIndex()).isEqualTo(0);
    assertThatThrownBy(() -> plans.check(ws, "bp_ex2", "traffic", "크림", null))
        .hasMessageContaining("계획에 없어요");
    assertThatThrownBy(() -> plans.check(ws, "bp_ex2", "awareness", "세럼", null))
        .hasMessageContaining("계획에 없어요");
  }

  @Test
  void 고객이_없는_브랜드는_계획_없이도_만들_수_있고_고객이_있는데_승인된_계획이_없으면_막힌다() {
    assertThat(plans.check("ws_ex3", "bp_ex3", "traffic", "세럼", null).bundleIndex()).isNull();

    Member client = new Member("c@ex4.com", "ws_ex4", Role.CLIENT, Instant.now());
    client.setBrandProfileId("bp_ex4");
    members.save(client);
    assertThatThrownBy(() -> plans.check("ws_ex4", "bp_ex4", "traffic", "세럼", null))
        .hasMessageContaining("승인된 광고 계획이 없어요");
  }

  @Test
  void 효과_없음으로_끝난_요소를_알려_준다() {
    String ws = "ws_ex5";
    Tournament t = experiment(ws, "t_ex5", "bp_ex5", 0, "running");
    TourRound r = new TourRound();
    r.setIndex(1);
    r.setAxis("headline");
    r.setStatus("settled");
    TourRound.Verdict v = new TourRound.Verdict();
    v.setState("inconclusive");
    r.setVerdict(v);
    t.addRound(r);
    tournaments.saveAndFlush(t);

    assertThat(plans.noEffectElements(ws, "bp_ex5", "traffic", "세럼")).isEqualTo(Map.of("headline", 1));
    assertThat(plans.noEffectElements(ws, "bp_ex5", "awareness", "세럼")).isEmpty();
  }

  /** Gemini 를 부르지 않고 정해 둔 응답을 돌려준다 (챌린저 카피 테스트와 같은 방식). */
  static class StubNext extends NextInternalClient {
    static String reply;

    StubNext() {
      super(JSON, "http://stub", "s");
    }

    @Override
    public tools.jackson.databind.JsonNode post(String path, Map<String, Object> body) {
      return JSON.readTree(reply);
    }
  }

  @Test
  void 가설_초안은_길이가_맞는_것만_3개까지_돌려주고_실제_확정_기록만_근거로_단다() {
    String ws = "ws_ex6";
    Learning l = new Learning();
    l.setId("t_x_r1");
    l.setOwnerKey(ws);
    l.setUpdatedAt(Instant.now());
    l.setBrandProfileId("bp_ex6");
    l.setSentence("헤드라인에 숫자를 넣었더니 클릭이 늘었어요.");
    l.setTournamentId("t_x");
    l.setRoundIndex(1);
    l.setResult(Learnings.CHALLENGER_WON);
    l.setCreatedAt("2026-07-01T00:00:00Z");
    l.setStatus(Learnings.CONFIRMED);
    learnings.save(l);

    StubNext.reply =
        "{\"drafts\":["
            + "{\"statement\":\"헤드라인에 가격을 넣으면 클릭률이 올라갈 것이다\",\"learningId\":\"t_x_r1\"},"
            + "{\"statement\":\"짧음\",\"learningId\":null},"
            + "{\"statement\":\"첫 문장에 질문을 던지면 더 오래 읽을 것이다\",\"learningId\":\"없는번호\"},"
            + "{\"statement\":\"혜택을 맨 앞에 쓰면 클릭이 늘어날 것이다\"},"
            + "{\"statement\":\"네 번째 초안은 잘려야 하는 문장입니다 정말로\"}]}";
    HypothesisDrafts drafts = new HypothesisDrafts(new StubNext(), learnings, learningUse);

    List<HypothesisDrafts.Draft> out =
        drafts.draft(ws, new HypothesisDrafts.Input("bp_ex6", "세럼", "traffic", "headline", "", ""));
    assertThat(out).hasSize(3);
    assertThat(out.get(0).basis()).startsWith("배운 것: 헤드라인에 숫자를");
    assertThat(out.get(1).basis()).isEqualTo(HypothesisDrafts.NO_BASIS); // 지어낸 번호는 근거로 쓰지 않는다
    assertThat(out.get(2).learningId()).isNull();
    assertThat(learnings.findById("t_x_r1").orElseThrow().getUsedCount()).isEqualTo(1);
  }

  @Test
  void 가설_초안을_하나도_못_만들면_직접_쓰라고_안내한다() {
    StubNext.reply = "{\"drafts\":[]}";
    HypothesisDrafts drafts = new HypothesisDrafts(new StubNext(), learnings, learningUse);
    assertThatThrownBy(() -> drafts.draft("ws_ex7", new HypothesisDrafts.Input("bp", "세럼", "traffic", "headline", "", "")))
        .hasMessageContaining("직접 적어");
  }

  @Test
  void 하루_예산_제안은_모자란_노출을_3일_안에_채울_금액을_천원_단위로_올린다() {
    // 노출 2,400회에 9만 원 → 1,000회당 37,500원. 모자란 620회 × 2소재 = 46,500원을 3일에 나눠 하루 15,500원 더.
    assertThat(UnjudgeableService.suggestedDailyBudget(30_000, 620, 90_000, 2_400)).isEqualTo(46_000);
    assertThat(UnjudgeableService.suggestedDailyBudget(30_000, 620, 0, 0)).isEqualTo(45_000); // 성과가 없으면 1.5배
  }
}
