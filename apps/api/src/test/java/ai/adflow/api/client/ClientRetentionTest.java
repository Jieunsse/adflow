package ai.adflow.api.client;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class ClientRetentionTest {

  private static final LocalDate TODAY = LocalDate.of(2026, 11, 19);

  private static Client client(String stage, String contractStart, String end, Instant updatedAt) {
    Client c = new Client();
    c.setStage(stage);
    c.setContractStart(contractStart);
    c.setContractEnd(end);
    c.setUpdatedAt(updatedAt);
    return c;
  }

  @Test
  void 계약_안_한_고객사는_마지막_연락_1년_뒤에_지운다() {
    Client c = client("inquiry", null, null, Instant.parse("2025-11-01T00:00:00Z"));
    assertTrue(ClientRetention.expired(c, null, TODAY));
    // 최근 메모가 있으면 그 날부터 센다.
    assertFalse(ClientRetention.expired(c, Instant.parse("2026-06-01T00:00:00Z"), TODAY));
  }

  @Test
  void 계약이_끝난_고객사는_종료_1년_뒤에_지우고_진행_중이면_두는다() {
    assertTrue(ClientRetention.expired(client("ended", "2024-01-01", "2025-10-31", Instant.now()), null, TODAY));
    assertFalse(ClientRetention.expired(client("ended", "2024-01-01", "2026-03-31", Instant.now()), null, TODAY));
    assertFalse(ClientRetention.expired(client("contract", "2024-01-01", "2027-01-01", Instant.parse("2020-01-01T00:00:00Z")), null, TODAY));
  }
}
