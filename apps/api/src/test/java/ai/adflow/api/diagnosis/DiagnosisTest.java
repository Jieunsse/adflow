package ai.adflow.api.diagnosis;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import ai.adflow.api.account.Mailer;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

/** 무료 진단 신청 (Landing-adflow.md 6절). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestPropertySource(properties = "app.mail.owner=owner@adflow.test")
@Import(DiagnosisTest.Stubs.class)
class DiagnosisTest {

  static class StubMailer extends Mailer {
    static final List<String> sent = new ArrayList<>();
    static boolean fail = false;

    StubMailer() {
      super("", "");
    }

    @Override
    public void send(String to, String subject, String text) {
      if (fail) throw new IllegalStateException("메일 서버 다운");
      sent.add(to + "\n" + subject + "\n" + text);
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

  @Autowired private MockMvc mockMvc;
  @Autowired private DiagnosisRequestRepository requests;

  private static final String OK =
      "{\"name\":\"김지은\",\"phone\":\"010-1234-5678\",\"brand\":\"꽃집\",\"email\":\"Kim@Shop.kr\","
          + "\"monthlySpend\":\"100to300\",\"ranMetaAds\":true,\"agreePrivacy\":true,\"utmSource\":\"meta\"}";

  private ResultActions call(String json, String secret) throws Exception {
    return mockMvc.perform(post("/internal/diagnosis-requests")
        .header("X-Internal-Secret", secret).contentType(MediaType.APPLICATION_JSON).content(json));
  }

  @Test
  void 저장하고_대표에게_알린다() throws Exception {
    long before = requests.count();
    call(OK, "test-internal-secret").andExpect(status().isOk());
    assertThat(requests.count()).isEqualTo(before + 1);
    String last = StubMailer.sent.get(StubMailer.sent.size() - 1);
    assertThat(last).startsWith("owner@adflow.test\n").contains("꽃집", "01012345678", "100~300만 원", "meta");
  }

  @Test
  void 메일이_실패해도_신청은_저장된다() throws Exception {
    long before = requests.count();
    StubMailer.fail = true;
    try {
      call(OK, "test-internal-secret").andExpect(status().isOk());
    } finally {
      StubMailer.fail = false;
    }
    assertThat(requests.count()).isEqualTo(before + 1);
  }

  @Test
  void 동의가_없거나_번호가_틀리면_거절한다() throws Exception {
    call(OK.replace("\"agreePrivacy\":true", "\"agreePrivacy\":false"), "test-internal-secret")
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.error").value("개인정보 수집에 동의해야 신청할 수 있어요."));
    call(OK.replace("010-1234-5678", "02-123-4567"), "test-internal-secret").andExpect(status().isBadRequest());
    call(OK.replace("100to300", "lots"), "test-internal-secret").andExpect(status().isBadRequest());
  }

  @Test
  void 내부_시크릿_없이는_못_부른다() throws Exception {
    call(OK, "wrong").andExpect(status().isUnauthorized());
  }
}
