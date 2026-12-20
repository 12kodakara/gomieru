import type { PlasticChecker, PlasticCheckerQuestion, PlasticCheckerResult } from "./types";

export interface CheckerStep {
  question: PlasticCheckerQuestion;
  optionIndex: number;
}

export interface CheckerState {
  /** 回答済みの質問と選んだ選択肢 */
  steps: CheckerStep[];
  /** 次に答える質問(判定結果が出ている場合はundefined) */
  current?: PlasticCheckerQuestion;
  resultId?: string;
  result?: PlasticCheckerResult;
}

/**
 * 選んだ選択肢の番号列から、回答済みの質問・次の質問・判定結果を求める。
 * 判定条件はデータ(municipality-rules の plasticSorting.checker)だけで決まり、
 * 表示側は分岐を持たない。不正な番号や存在しない参照は、そこで回答を打ち切る。
 */
export function walkChecker(checker: PlasticChecker, answers: number[]): CheckerState {
  const byId = new Map(checker.questions.map((question) => [question.id, question]));
  const steps: CheckerStep[] = [];
  let current = byId.get(checker.start);

  for (const optionIndex of answers) {
    const option = current?.options[optionIndex];
    if (!current || !option) break;
    steps.push({ question: current, optionIndex });
    if (option.result) {
      return { steps, resultId: option.result, result: checker.results[option.result] };
    }
    current = option.next ? byId.get(option.next) : undefined;
  }

  return { steps, current };
}
