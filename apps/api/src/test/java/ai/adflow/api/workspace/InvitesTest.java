package ai.adflow.api.workspace;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ai.adflow.api.account.Mailer;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/** 고객 초대(7일·1회용·3명), 초대 수락, 로그인 방법 끊기, 활성 브랜드 기억 (기능 10·11, 기능명세 1.2). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(InvitesTest.Stubs.class)
class InvitesTest {

  static class StubMailer extends Mailer {
    static final List<String> sent = new ArrayList<>();

    StubMailer() {
      super("", "");
    }

    @Override
    public void send(String to, String subject, String text) {
      sent.add(to + "\n" + text);
    }

    static String lastToken(String to) {
      String last = sent.stream().filter(m -> m.startsWith(to + "\n")).reduce((a, b) -> b).orElseThrow();
      Matcher m = Pattern.compile("/invite/([A-Za-z0-9_-]+)").matcher(last);
      assertThat(m.find()).isTrue();
      return m.group(1);
    }
  }

  @TestConfiguration
  static class Stubs {
    @Bean
    @Primary
    Mailer stubMailer() {
      return new StubMailer();
    }
  }

  private static final String SECRET = "test-internal-secret";

  @Autowired private MockMvc mockMvc;
  @Autowired private InviteRepository invites;

  private static RequestPostProcessor as(String email, String role) {
    return jwt().jwt(j -> j.subject(email).claim("email", email))
        .authorities(new SimpleGrantedAuthority("ROLE_" + role));
  }

  private void brand(String lead, String id) throws Exception {
    mockMvc
        .perform(post("/stores/brand-profiles").with(as(lead, "LEAD")).contentType(MediaType.APPLICATION_JSON)
            .content("{\"item\":{\"id\":\"" + id + "\",\"name\":\"오늘의꽃\"}}"))
        .andExpect(status().isOk());
  }

  private ResultActions invite(String by, String role, String email, String brandId) throws Exception {
    return mockMvc.perform(post("/workspace/invites").with(as(by, role)).contentType(MediaType.APPLICATION_JSON)
        .content("{\"email\":\"" + email + "\",\"brandProfileId\":\"" + brandId + "\"}"));
  }

  private ResultActions info(String token) throws Exception {
    return mockMvc.perform(post("/auth/account/invite-info").header("X-Internal-Secret", SECRET)
        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"" + token + "\"}"));
  }

  private ResultActions exchange(String email, String provider) throws Exception {
    return mockMvc.perform(post("/auth/exchange").header("X-Internal-Secret", SECRET).contentType(MediaType.APPLICATION_JSON)
        .content("{\"ownerKey\":\"" + email + "\",\"email\":\"" + email + "\",\"client\":true,\"provider\":\"" + provider + "\"}"));
  }

  @Test
  void 초대하면_메일이_가고_초대받은_이메일로_로그인할_때_고객이_되며_링크는_한_번만_쓴다() throws Exception {
    brand("inv1lead@example.com", "bp_inv1");
    invite("inv1lead@example.com", "LEAD", "Kim@Brand1.com", "bp_inv1").andExpect(status().isOk());
    String token = StubMailer.lastToken("kim@brand1.com");

    info(token)
        .andExpect(jsonPath("$.status").value("ok"))
        .andExpect(jsonPath("$.brandName").value("오늘의꽃"))
        .andExpect(jsonPath("$.maskedEmail").value("k***@brand1.com"))
        .andExpect(jsonPath("$.email").value("kim@brand1.com"));
    info("nope").andExpect(jsonPath("$.status").value("unknown"));

    // 초대가 없는 이메일은 고객으로 못 들어온다.
    exchange("other@brand1.com", "google").andExpect(status().isForbidden());
    exchange("kim@brand1.com", "google").andExpect(status().isOk()).andExpect(jsonPath("$.role").value("고객"));
    info(token).andExpect(jsonPath("$.status").value("used")).andExpect(jsonPath("$.email").doesNotExist());
    // 이미 고객이 된 사람은 다시 로그인해도 같은 계정이다.
    exchange("kim@brand1.com", "kakao").andExpect(status().isOk());
  }

  @Test
  void 만료된_링크는_만료로_답하고_그_이메일로는_고객이_될_수_없다() throws Exception {
    brand("inv2lead@example.com", "bp_inv2");
    invite("inv2lead@example.com", "LEAD", "lee@brand2.com", "bp_inv2").andExpect(status().isOk());
    String token = StubMailer.lastToken("lee@brand2.com");
    invites.findAll().stream().filter(i -> i.getEmail().equals("lee@brand2.com"))
        .forEach(i -> { i.setExpiresAt(Instant.now().minusSeconds(1)); invites.save(i); });

    info(token).andExpect(jsonPath("$.status").value("expired"));
    exchange("lee@brand2.com", "google").andExpect(status().isForbidden());
  }

  @Test
  void 고객사마다_3명까지이고_초대_중인_사람도_센다() throws Exception {
    brand("inv3lead@example.com", "bp_inv3");
    for (String n : List.of("a", "b", "c")) invite("inv3lead@example.com", "LEAD", n + "@brand3.com", "bp_inv3").andExpect(status().isOk());
    invite("inv3lead@example.com", "LEAD", "d@brand3.com", "bp_inv3").andExpect(status().isBadRequest());
    // 같은 사람을 다시 초대하는 것은 자리를 더 쓰지 않는다.
    invite("inv3lead@example.com", "LEAD", "a@brand3.com", "bp_inv3").andExpect(status().isOk());
  }

  @Test
  void 담당_직원은_초대할_수_있고_담당이_아닌_팀원은_못_한다() throws Exception {
    brand("inv4lead@example.com", "bp_inv4");
    for (String m : List.of("inv4mgr@example.com", "inv4other@example.com")) {
      mockMvc.perform(post("/workspace/members").with(as("inv4lead@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON)
          .content("{\"email\":\"" + m + "\",\"role\":\"팀원·게재\"}")).andExpect(status().isOk());
    }
    mockMvc.perform(put("/brands/bp_inv4/manager").with(as("inv4lead@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON)
        .content("{\"email\":\"inv4mgr@example.com\"}")).andExpect(status().isOk());

    invite("inv4other@example.com", "MEMBER_PUBLISH", "x@brand4.com", "bp_inv4").andExpect(status().isForbidden());
    invite("inv4mgr@example.com", "MEMBER_PUBLISH", "x@brand4.com", "bp_inv4").andExpect(status().isOk());
    invite("inv4lead@example.com", "LEAD", "inv4other@example.com", "bp_inv4").andExpect(status().isConflict());

    String id = mockMvc.perform(get("/workspace/invites").param("brandProfileId", "bp_inv4").with(as("inv4mgr@example.com", "MEMBER_PUBLISH")))
        .andExpect(jsonPath("$.items[0].email").value("x@brand4.com")).andReturn().getResponse().getContentAsString()
        .replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");
    mockMvc.perform(delete("/workspace/invites/" + id).with(as("inv4other@example.com", "MEMBER_PUBLISH"))).andExpect(status().isForbidden());
    mockMvc.perform(delete("/workspace/invites/" + id).with(as("inv4mgr@example.com", "MEMBER_PUBLISH"))).andExpect(status().isOk());
    info(StubMailer.lastToken("x@brand4.com")).andExpect(jsonPath("$.status").value("used"));
  }

  @Test
  void 로그인_방법은_마지막_하나를_끊을_수_없고_끊은_방법으로는_들어올_수_없다() throws Exception {
    brand("inv5lead@example.com", "bp_inv5");
    invite("inv5lead@example.com", "LEAD", "c@brand5.com", "bp_inv5").andExpect(status().isOk());
    exchange("c@brand5.com", "google").andExpect(status().isOk());

    RequestPostProcessor client = as("c@brand5.com", "CLIENT");
    mockMvc.perform(delete("/portal/login-methods").param("provider", "google").with(client)).andExpect(status().isBadRequest());
    mockMvc.perform(put("/portal/login-methods").with(client).contentType(MediaType.APPLICATION_JSON).content("{\"provider\":\"kakao\"}"))
        .andExpect(status().isOk());
    mockMvc.perform(put("/portal/login-methods").with(client).contentType(MediaType.APPLICATION_JSON).content("{\"provider\":\"email\"}"))
        .andExpect(status().isBadRequest());
    mockMvc.perform(delete("/portal/login-methods").param("provider", "google").with(client)).andExpect(status().isOk());
    mockMvc.perform(get("/portal/login-methods").with(client))
        .andExpect(jsonPath("$.methods.google").value(false))
        .andExpect(jsonPath("$.methods.kakao").value(true));

    exchange("c@brand5.com", "google").andExpect(status().isForbidden());
    exchange("c@brand5.com", "kakao").andExpect(status().isOk());
    // 직원 화면은 고객이 쓸 수 없다.
    mockMvc.perform(get("/workspace/invites").param("brandProfileId", "bp_inv5").with(client)).andExpect(status().isForbidden());
  }

  @Test
  void 마지막으로_고른_브랜드를_사람마다_기억하고_브랜드_요약을_준다() throws Exception {
    brand("inv6lead@example.com", "bp_inv6");
    mockMvc.perform(get("/me/active-brand").with(as("inv6lead@example.com", "LEAD"))).andExpect(jsonPath("$.brandId").doesNotExist());
    mockMvc.perform(put("/me/active-brand").with(as("inv6lead@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON)
        .content("{\"brandId\":\"nope\"}")).andExpect(status().isBadRequest());
    mockMvc.perform(put("/me/active-brand").with(as("inv6lead@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON)
        .content("{\"brandId\":\"bp_inv6\"}")).andExpect(status().isOk());
    mockMvc.perform(get("/me/active-brand").with(as("inv6lead@example.com", "LEAD"))).andExpect(jsonPath("$.brandId").value("bp_inv6"));
    mockMvc.perform(put("/me/active-brand").with(as("inv6lead@example.com", "LEAD")).contentType(MediaType.APPLICATION_JSON)
        .content("{\"brandId\":\"all\"}")).andExpect(status().isOk());

    mockMvc.perform(get("/brands/overview").with(as("inv6lead@example.com", "LEAD")))
        .andExpect(jsonPath("$.items[0].id").value("bp_inv6"))
        .andExpect(jsonPath("$.items[0].adAccountReady").value(false))
        .andExpect(jsonPath("$.items[0].activeExperiments").value(0));
  }
}
