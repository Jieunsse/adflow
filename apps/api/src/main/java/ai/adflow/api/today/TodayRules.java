package ai.adflow.api.today;

import ai.adflow.api.learning.Learning;
import ai.adflow.api.learning.Learnings;
import ai.adflow.api.plan.PlanReminders;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;

/** 오늘의 결정 규칙 중 시계·DB 없이 정해지는 것 (정책서 15.1). */
final class TodayRules {

  private TodayRules() {}

  /** 첫 영업일이 지나야 "계획 없음"이 오늘의 결정으로 올라온다 (기능명세 12-1). */
  static boolean planOverdue(LocalDate today) {
    return today.isAfter(PlanReminders.firstBusinessDay(YearMonth.from(today)));
  }

  /** 지난 실험이 바꾼 요소의 다음 요소. 이미지는 1차 실제 게재에서 쓰지 않으므로 헤드라인과 카피만 돈다. */
  static String nextElement(String axis) {
    return "headline".equals(axis) ? "primary_text" : "headline";
  }

  static String elementLabel(String axis) {
    return "primary_text".equals(axis) ? "카피" : "헤드라인";
  }

  /** 확정된 배운 것 하나에서 다음 실험 가설 문장을 만든다. 이긴 방향이 없으면(차이 없음 등) 제안하지 않는다. */
  static String hypothesis(Learning l) {
    if (!Learnings.CHALLENGER_WON.equals(l.getResult()) || l.getAxis() == null) return null;
    return "지난 실험에서 " + elementLabel(l.getAxis()) + "을 바꾼 소재가 이겼어요. "
        + elementLabel(nextElement(l.getAxis())) + "도 같은 방향으로 바꾸면 클릭률이 더 오를 거예요.";
  }

  static String newExperimentLink(String hypothesis, String element) {
    return "/ab-tests/new?hypothesis=" + encode(hypothesis) + "&element=" + encode(element);
  }

  private static String encode(String s) {
    return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
  }
}
