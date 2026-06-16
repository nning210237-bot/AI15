import { NextRequest, NextResponse } from "next/server";
import { seedStore, store } from "@/lib/store";
import { callOpenAIText } from "@/lib/openai";
import { fillUniversalAssessmentPrompt } from "@/lib/templates/universal-assessment";
import { createTopicAwareCaseAndCourse, buildTopicAwareLesson } from "@/lib/topic-aware-engine";

export async function POST(req: NextRequest) {
  seedStore();
  const input = await req.json();

  // Always build a topic-aware local lesson first so topic/case/questions/checklist are aligned.
  let { caseItem, courseItem, lesson } = createTopicAwareCaseAndCourse(input);
  let source = "topic-aware";

  // If OpenAI is available, use it only to enrich the full lesson text.
  // The student-facing questions, persona, role, checklist source remain topic-aware to avoid mismatch.
  try {
    const prompt = fillUniversalAssessmentPrompt(input);
    const text = await callOpenAIText(prompt, 0.2);
    if (text) {
      const local = buildTopicAwareLesson(input);
      lesson = `${text}

---

# TeachFlow AI Topic-Aware Alignment

以下為平台鎖定之學員練習題目、AI角色與Checklist，確保教師端與學員端一致。

## 學員練習題目
${local.questions.map((q, i) => `${i + 1}. ${q.stem}
參考答案：${q.answer}`).join("\n\n")}

## AI角色
${local.role}

## Knowledge Bank
${local.profile.knowledge}
`;
      caseItem = { ...caseItem, content: lesson, lesson };
      source = "openai+topic-aware";
    }
  } catch {}

  store.cases.unshift(caseItem as any);
  store.courses.unshift(courseItem as any);

  return NextResponse.json({
    ok: true,
    source,
    lesson,
    prompt: "Topic-Aware Engine used. OpenAI enrichment optional.",
    case: caseItem,
    course: courseItem,
    studentPracticeUrl: `/student/course/${courseItem.id}`,
  });
}
