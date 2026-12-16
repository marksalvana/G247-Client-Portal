// Quiz helpers shared by server and client.
export type QuestionType = 'multiple_choice' | 'essay'
export type EssayGrade = { accepted: boolean; feedback?: string | null }

export const wordCount = (text: string) => (text.trim().match(/\S+/g) ?? []).length

// Final score once essays are reviewed: each question counts equally.
export function finalScore(mcCorrect: number, essayGrades: Record<string, EssayGrade>, questionCount: number) {
  const accepted = Object.values(essayGrades).filter(g => g.accepted).length
  return questionCount ? Math.round(((mcCorrect + accepted) / questionCount) * 100) : 0
}
