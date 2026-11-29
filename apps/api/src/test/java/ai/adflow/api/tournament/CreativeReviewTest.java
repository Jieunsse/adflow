package ai.adflow.api.tournament;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** 소재 저장·검수·브랜드 규칙 검사 (기능 2, 정책서 7.1·9.6·10.2·11.1). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CreativeReviewTest {

  @Autowired private MockMvc mockMvc;
  @Autowired private TournamentRepository repository;

  private static RequestPostProcessor as(String email, String role) {
    return jwt().jwt(j -> j.subject(email).claim("email", email)).authorities(new SimpleGrantedAuthority("ROLE_" + role));
  }

  private static Tournament.Variant variant(String h, String p) {
    Tournament.Variant v = new Tournament.Variant();
    v.setHeadline(h);
    v.setPrimaryText(p);
    return v;
  }

  /** 팀장의 워크스페이스에 브랜드(규칙 포함)·연결·"소재 준비 중" 실험(바꾸는 요소 = 헤드라인)을 만든다. */
  private void setup(String lead, String brandId, String id, String policy) throws Exception {
    mockMvc
        .perform(
            post("/stores/brand-profiles")
                .with(as(lead, "LEAD"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"item\":{\"id\":\"" + brandId + "\",\"name\":\"브랜드\",\"policy\":" + policy + "}}"))
        .andExpect(status().isOk());
    mockMvc
        .perform(
            put("/brands/" + brandId + "/connection")
                .with(as(lead, "LEAD"))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"adAccountId\":\"act_" + id + "\",\"pageId\":\"pg_1\"}"))
        .andExpect(status().isOk());
    String ws =
        com.jayway.jsonpath.JsonPath.read(
            mockMvc.perform(get("/me").with(as(lead, "LEAD"))).andReturn().getResponse().getContentAsString(), "$.workspaceId");

    Tournament t = new Tournament();
    t.setId(id);
    t.setOwnerKey(ws);
    t.setUpdatedAt(Instant.now());
    t.setBrandProfileId(brandId);
    t.setProductId("p");
    t.setProductName("세럼");
    t.setTone("warm");
    t.setObjective("traffic");
    t.setDailyBudget(30000.0);
    t.setChampion(variant("기준 제목", "기준 본문"));
    t.setChampionCtr(1.5);
    t.setChampionConfirmed(true);
    t.setAxisCursor(0);
    t.setSpentBudget(0.0);
    t.setStatus("running");
    t.setCreatedAt("2026-07-01T00:00:00Z");
    t.setRounds(new ArrayList<>());
    t.setChangeElement("headline");
    t.setExperimentState(ExperimentStates.CREATIVE_PREP);
    TournamentDelivery d = new TournamentDelivery();
    d.setAccessToken("tok");
    d.setOwnerEmail(lead);
    d.setLinkUrl("https://x.com");
    d.setCtaType("LEARN_MORE");
    d.setCountries(List.of("KR"));
    d.setAgeMin(20);
    d.setAgeMax(45);
    d.setRoundDays(4);
    t.setDelivery(d);
    repository.saveAndFlush(t);
  }

  private ResultActions creative(String email, String role, String id, String path, String body) throws Exception {
    var req = post("/experiments/" + id + "/creative" + path).with(as(email, role));
    if (body != null) req = req.contentType(MediaType.APPLICATION_JSON).content(body);
    return mockMvc.perform(req);
  }

  private ResultActions launch(String email, String id) throws Exception {
    return mockMvc.perform(post("/stores/tournaments/" + id + "/launch-request").with(as(email, "LEAD")));
  }

  @Test
  void 바꾸는_요소만_저장되고_검수를_마쳐야_게재를_요청할_수_있다() throws Exception {
    setup("cr1@example.com", "bp_cr1", "t_cr1", "[]");

    creative("cr1@example.com", "LEAD", "t_cr1", "", "{\"headline\":\"새 제목\",\"primaryText\":\"바꾸려는 본문\",\"origin\":\"human\"}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tournament.pendingChallenger.headline").value("새 제목"))
        // 바꾸는 요소가 아닌 본문은 기준 소재와 같게 잠긴다.
        .andExpect(jsonPath("$.tournament.pendingChallenger.primaryText").value("기준 본문"))
        .andExpect(jsonPath("$.tournament.creativeHumanEdited").value(true))
        .andExpect(jsonPath("$.check.blocks").value(0));

    launch("cr1@example.com", "t_cr1")
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("소재 검수가 아직이에요. 소재 화면에서 검수를 요청해 주세요."));

    creative("cr1@example.com", "LEAD", "t_cr1", "/request-review", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tournament.experimentState").value("in_review"));
    // 검수 중에는 게재를 요청할 수 없다.
    launch("cr1@example.com", "t_cr1").andExpect(status().isBadRequest());

    creative("cr1@example.com", "LEAD", "t_cr1", "/complete-review", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tournament.experimentState").value("creative_prep"))
        .andExpect(jsonPath("$.tournament.creativeReviewedBy").value("cr1@example.com"));

    launch("cr1@example.com", "t_cr1").andExpect(status().isOk()).andExpect(jsonPath("$.launchRequest.status").value("pending"));

    // 요청한 뒤 소재를 고치면 요청이 취소되고 검수 완료 표시도 사라진다 (정책서 9.6).
    creative("cr1@example.com", "LEAD", "t_cr1", "", "{\"headline\":\"더 새 제목\",\"origin\":\"human\"}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tournament.launchRequest").doesNotExist())
        .andExpect(jsonPath("$.tournament.creativeReviewedBy").doesNotExist())
        .andExpect(jsonPath("$.tournament.experimentState").value("creative_prep"));
  }

  @Test
  void 금지어를_쓰면_어긴_위치를_알려_주고_검수를_요청할_수_없다() throws Exception {
    setup("cr2@example.com", "bp_cr2", "t_cr2", "[{\"type\":\"prohibited_words\",\"data\":{\"words\":[\"최고\"]}}]");

    creative("cr2@example.com", "LEAD", "t_cr2", "", "{\"headline\":\"최 고의 세럼\",\"origin\":\"human\"}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.check.blocks").value(1))
        .andExpect(jsonPath("$.check.violations[0].rule").value("금지어"))
        .andExpect(jsonPath("$.check.violations[0].field").value("headline"))
        .andExpect(jsonPath("$.check.violations[0].start").value(0))
        .andExpect(jsonPath("$.check.violations[0].end").value(3));

    creative("cr2@example.com", "LEAD", "t_cr2", "/request-review", null)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("'최고' 말은 쓰면 안 돼요. 다른 말로 바꿔 주세요."));
  }

  @Test
  void 글자_수를_넘으면_저장할_수_없다() throws Exception {
    setup("cr3@example.com", "bp_cr3", "t_cr3", "[]");
    creative("cr3@example.com", "LEAD", "t_cr3", "", "{\"headline\":\"" + "가".repeat(26) + "\",\"origin\":\"human\"}")
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("헤드라인가 26자예요. 25자 이하로 줄여 주세요."));
  }

  @Test
  void 본인_검수를_끄면_콘텐츠_마케터만_검수할_수_있다() throws Exception {
    setup("cr4@example.com", "bp_cr4", "t_cr4", "[]");
    mockMvc
        .perform(put("/experiments/review-settings").with(as("cr4@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON).content("{\"selfReviewAllowed\":false}"))
        .andExpect(status().isOk());
    // 팀장이 아니면 바꿀 수 없다.
    mockMvc
        .perform(post("/workspace/members").with(as("cr4@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"cr4rv@example.com\",\"role\":\"팀원·검토\"}"))
        .andExpect(status().isOk());
    mockMvc
        .perform(put("/experiments/review-settings").with(as("cr4rv@example.com", "MEMBER_REVIEW")).contentType(MediaType.APPLICATION_JSON).content("{\"selfReviewAllowed\":true}"))
        .andExpect(status().isForbidden());

    creative("cr4@example.com", "LEAD", "t_cr4", "", "{\"headline\":\"새 제목\",\"origin\":\"ai\"}").andExpect(status().isOk());
    creative("cr4@example.com", "LEAD", "t_cr4", "/request-review", null).andExpect(status().isOk());
    creative("cr4@example.com", "LEAD", "t_cr4", "/complete-review", null).andExpect(status().isForbidden());

    // 검수할 것 목록에는 검수할 수 있는 사람에게만 보인다.
    mockMvc.perform(get("/experiments/approvals").with(as("cr4@example.com", "LEAD"))).andExpect(jsonPath("$.toReview.length()").value(0));
    mockMvc
        .perform(get("/experiments/approvals").with(as("cr4rv@example.com", "MEMBER_REVIEW")))
        .andExpect(jsonPath("$.toReview.length()").value(1));

    creative("cr4rv@example.com", "MEMBER_REVIEW", "t_cr4", "/complete-review", null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.tournament.creativeReviewedBy").value("cr4rv@example.com"))
        .andExpect(jsonPath("$.tournament.creativeAi").value("Gemini"));
  }

  @Test
  void AI로_만든_소재는_표시를_확인해야_요청할_수_있고_승인_목록에_예산이_나온다() throws Exception {
    setup("cr5@example.com", "bp_cr5", "t_cr5", "[]");
    creative("cr5@example.com", "LEAD", "t_cr5", "", "{\"headline\":\"새 제목\",\"origin\":\"ai\"}").andExpect(status().isOk());
    creative("cr5@example.com", "LEAD", "t_cr5", "/request-review", null).andExpect(status().isOk());
    creative("cr5@example.com", "LEAD", "t_cr5", "/complete-review", null).andExpect(status().isOk());

    mockMvc
        .perform(get("/stores/tournaments/t_cr5/launch-check").with(as("cr5@example.com", "LEAD")))
        .andExpect(jsonPath("$.failure.code").value("ai-label"));
    launch("cr5@example.com", "t_cr5").andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("AI로 만든 소재예요. 표시 여부를 확인해 주세요."));

    mockMvc
        .perform(post("/stores/tournaments/t_cr5/launch-request").with(as("cr5@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON).content("{\"aiLabelConfirmed\":true}"))
        .andExpect(status().isOk());
    assertThat(repository.findById("t_cr5").orElseThrow().getLaunchRequest().getAiConfirmedBy()).isEqualTo("cr5@example.com");

    mockMvc
        .perform(get("/experiments/approvals").with(as("cr5@example.com", "LEAD")))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.toApprove[0].tournament.id").value("t_cr5"))
        .andExpect(jsonPath("$.toApprove[0].estimatedTotal").value(120000.0))
        .andExpect(jsonPath("$.toApprove[0].canApprove").value(true))
        .andExpect(jsonPath("$.mine[0].tournament.id").value("t_cr5"));
    // 담당 브랜드 거름: 담당이 정해지지 않았으면 scope=mine 에는 나오지 않는다.
    mockMvc.perform(get("/experiments/approvals?scope=mine").with(as("cr5@example.com", "LEAD"))).andExpect(jsonPath("$.toApprove.length()").value(0));
  }
}
