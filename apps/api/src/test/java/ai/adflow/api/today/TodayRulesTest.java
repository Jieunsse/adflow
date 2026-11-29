package ai.adflow.api.today;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import ai.adflow.api.learning.Learning;
import ai.adflow.api.plan.PlanReminders;
import java.time.LocalDate;
import java.time.YearMonth;
import org.junit.jupiter.api.Test;

class TodayRulesTest {

  @Test
  void 첫_영업일은_주말을_건너뛴다() {
    // 2026-11-01 은 일요일이다.
    assertEquals(LocalDate.of(2026, 11, 2), PlanReminders.firstBusinessDay(YearMonth.of(2026, 11)));
    assertEquals(LocalDate.of(2026, 12, 1), PlanReminders.firstBusinessDay(YearMonth.of(2026, 12)));
  }

  @Test
  void 계획_없음은_첫_영업일이_지나야_올라온다() {
    assertFalse(TodayRules.planOverdue(LocalDate.of(2026, 11, 2)));
    assertTrue(TodayRules.planOverdue(LocalDate.of(2026, 11, 3)));
  }

  @Test
  void 이긴_소재만_다음_가설이_되고_링크는_인코딩된다() {
    Learning won = new Learning();
    won.setResult("challenger_won");
    won.setAxis("headline");
    String h = TodayRules.hypothesis(won);
    assertTrue(h.contains("카피"));
    assertEquals("primary_text", TodayRules.nextElement("headline"));
    String link = TodayRules.newExperimentLink(h, "primary_text");
    assertTrue(link.startsWith("/ab-tests/new?hypothesis=") && link.endsWith("&element=primary_text"));
    assertFalse(link.contains(" "));

    Learning tie = new Learning();
    tie.setResult("no_difference");
    tie.setAxis("headline");
    assertNull(TodayRules.hypothesis(tie));
  }
}
