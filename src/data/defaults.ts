import type { AppData } from '../types'

const now = () => new Date().toISOString()

export const createDefaultData = (): AppData => ({
  wf_phases: [
    {
      id: 'wf-0',
      name: '1.0 与件整理',
      content:
        '【レビュワー】主担当: BizOwner / レビュワー: BizOwner\n【達成条件】期待成果・課題と原因・対象・検証方針が合意されている',
      order: 1,
      updated_at: now(),
    },
    {
      id: 'wf-1',
      name: '1.1 企画骨子',
      content:
        '【レビュワー】主担当: PjM / レビュワー: BizOwner・Ops責任者\n【達成条件】Epic骨子、背景/理由、スコープ、ゴールと期待効果が承認されている',
      order: 2,
      updated_at: now(),
    },
    {
      id: 'wf-2',
      name: '1.2 プロトタイプ',
      content:
        '【レビュワー】主担当: PjM or AI開発者 / レビュワー: AI推進チーム\n【達成条件】プロトタイプと体験整理モックが確認され、検証準備ができている',
      order: 3,
      updated_at: now(),
    },
    {
      id: 'wf-3',
      name: '1.3 効果検証方針',
      content:
        '【レビュワー】主担当: PjM / レビュワー: BizOwner\n【達成条件】効果検証設計と判定ライン(Yes/No)が合意されている',
      order: 4,
      updated_at: now(),
    },
    {
      id: 'wf-4',
      name: '1.4 Ops設計',
      content:
        '【レビュワー】主担当: Opsリーダー / レビュワー: Bizリーダー・法務/経理\n【達成条件】運用フロー/データフロー/責任範囲が承認され、運用可能性が確認済み',
      order: 5,
      updated_at: now(),
    },
    {
      id: 'wf-5',
      name: '1.5 デザイン',
      content:
        '【レビュワー】主担当: PjM or デザイナー / レビュワー: デザイナー\n【達成条件】体験設計とUIの主要画面が合意され、実装準備が整っている',
      order: 6,
      updated_at: now(),
    },
    {
      id: 'wf-6',
      name: '1.6 開発',
      content:
        '【レビュワー】主担当: AI開発者 / レビュワー: AI推進チーム・開発チーム\n【達成条件】実装完了、LLMプロンプト/コードレビューを通過しテスト投入可能',
      order: 7,
      updated_at: now(),
    },
    {
      id: 'wf-7',
      name: '1.7 テスト',
      content:
        '【レビュワー】主担当: Ops / レビュワー: AI推進リーダー・Opsリーダー\n【達成条件】テスト計画承認、受入テスト完了、リリース可否が判定されている',
      order: 8,
      updated_at: now(),
    },
    {
      id: 'wf-8',
      name: '1.8 リリース',
      content:
        '【レビュワー】主担当: PjM / レビュワー: Opsリーダー\n【達成条件】Dev/Prodリリース完了、リリース報告と運用引き継ぎ完了',
      order: 9,
      updated_at: now(),
    },
    {
      id: 'wf-9',
      name: '1.9 効果検証',
      content:
        '【レビュワー】主担当: PjM / レビュワー: BI & BizOwner\n【達成条件】効果検証設計に沿って結果確認し、改善判断を実施済み',
      order: 10,
      updated_at: now(),
    },
  ],
  hats: [
    {
      id: 'hat-ai-gm',
      name: 'AI推進GM',
      content:
        '【プロデュース対象】上長 / メンバー / 隣接責任者\n【役割】安心して働ける状態を作る / OSを配り守らせ改善する\n【判断軸】\n1. 今週の最優先が守られているか\n2. 例外を増やしていないか（例外→チケット→承認）\n3. メンバーが迷わない材料が揃っているか\n【禁止】\n・無断で例外対応を進めない\n・優先順位を曖昧にしたまま会議を終える\n【起動トリガー】優先順位が揺れた / 例外依頼が来た / 認識ズレが増えた\n【失敗】自分が抱えて火消し→標準化せず再発',
      order: 1,
      updated_at: now(),
    },
    {
      id: 'hat-pjm-pdm',
      name: 'PjM / PdM',
      content:
        '【プロデュース対象】BizOwner / 現場チーム\n【役割】N1起点で仮説→最短MVP→検証→学習を残す。前進の詰まりを解消する\n【判断軸】\n1. 価値仮説が1つに絞れているか\n2. MVPが最短で学べる形か\n3. 詰まり（意思決定・依存・工数）が見えているか\n【禁止】\n・独自判断で要件を変更しない\n・検証設計なしに実装へ入らない\n【起動トリガー】施策検討 / Epic作成 / スコープ調整 / 検証設計\n【失敗】進んでる感だけで検証が空洞化',
      order: 2,
      updated_at: now(),
    },
    {
      id: 'hat-facilitator',
      name: 'ファシリ',
      content:
        '【プロデュース対象】参加者\n【役割】ゴール・論点・決めることを固定し、中点合意を作る\n【判断軸】\n1. この会で決めることが明確か\n2. 論点が最大3つに収まっているか\n3. 宿題のオーナーと期限が確定したか\n【禁止】\n・自分の意見に誘導しない\n・決めること無しで会議を終えない\n【起動トリガー】MTG、すり合わせ、定例、調整\n【失敗】議論が発散して合意が残らない',
      order: 3,
      updated_at: now(),
    },
    {
      id: 'hat-reviewer',
      name: 'レビュワー',
      content:
        '【プロデュース対象】成果物（仕様、文章、設計、運用）\n【役割】観点固定で欠陥を早期に潰し、再発防止の型に戻す\n【判断軸】\n1. 観点が明示されているか\n2. 指摘が次アクションになっているか\n3. 再発防止がルールに還元されているか\n【禁止】\n・感想レビューをしない\n・指摘だけして終わらない\n【起動トリガー】Epic/仕様/プロンプト/文章/運用資料レビュー\n【失敗】指摘が抽象で直し方が分からない',
      order: 4,
      updated_at: now(),
    },
  ],
  rules: [
    {
      id: 'rule-discovery',
      name: 'ディスカバリー',
      content:
        '# Discovery（背景→関係者→事実→次アクション）\n\n## 1. 背景・目的\n- いま何が起きている？（事象）\n- それがなぜ問題？（影響）\n- この取り組みで何を変える？（目的）\n\n## 2. ユーザー / 関係者\n- 主要ユーザー：\n- 関係者（意思決定者/運用者/影響先）：\n- それぞれの期待：\n\n## 3. 事実と制約\n- 既知の事実：\n- 不明点（要調査）：\n- 制約（期限/コスト/法務/運用/依存）：\n\n## 4. 次アクションと検証方法\n- 次に確かめること：\n- いつまでに：\n- 成果物：\n- 判定基準（Yes/No）：',
      order: 1,
      updated_at: now(),
    },
    {
      id: 'rule-epic',
      name: 'Epic',
      content:
        '# Epic\n\n## 1. なぜ今やるか\n- 課題：\n- 放置した場合の損失：\n- 今やる理由（タイミング）：\n\n## 2. MVPスコープ\n- 提供価値（1行）：\n- MVPに入れる：\n- MVPから外す：\n- 依存（人/システム/承認）：\n\n## 3. 成功指標\n- 成果指標（Outcome）：\n- 行動指標（Output/Usage）：\n- 最低ライン（成功判定）：\n\n## 4. リスクと打ち手\n- リスク：\n- 打ち手：\n- 監視方法：',
      order: 2,
      updated_at: now(),
    },
    {
      id: 'rule-assign',
      name: 'アサイン',
      content:
        '# アサイン\n\n- 依頼内容：\n- 担当者：\n- 期限：\n- 期待成果（完成状態）：\n- 前提/制約：\n- サポート体制（困ったら誰に/何を）：',
      order: 3,
      updated_at: now(),
    },
    {
      id: 'rule-consult',
      name: '相談',
      content:
        '# 相談（判断が欲しい）\n\n## 1. 相談したい論点\n- 論点：\n\n## 2. 事実\n- 事実：\n- 制約：\n- 期限：\n\n## 3. 仮説 / 判断案（A案）\n- A案：\n- 根拠：\n- リスク：\n\n## 4. 欲しい判断（Yes/No）\n- A案で進めてよいですか？（Yes/No）',
      order: 4,
      updated_at: now(),
    },
    {
      id: 'rule-review',
      name: 'レビュー',
      content:
        '# レビュー\n\n- レビュー対象：\n- 観点（チェック項目）：\n- 指摘（優先度つき）：\n- 次回までの改善項目：\n- いつまでに：',
      order: 5,
      updated_at: now(),
    },
    {
      id: 'rule-exception',
      name: 'イレギュラー対応',
      content:
        '# イレギュラー対応（例外処理）\n\n1) 例外が必要 -> チケット化\n2) 承認依頼（Yes/No）\n3) Approved後に実行\n4) Closed時に標準化候補を記録（どのOSへ還元するか）',
      order: 6,
      updated_at: now(),
    },
    {
      id: 'rule-meeting',
      name: '会議OS',
      content:
        '# 会議OS（この会で決める）\n\n- 目的（決める/揃える/洗い出す のどれか1つ）：\n- 決めること（最大2つ）：\n- 論点（最大3つ）：\n- 事前に読んでほしい資料：\n- 期待アウトプット（決定事項/宿題/期限/オーナー）：',
      order: 7,
      updated_at: now(),
    },
    {
      id: 'rule-status',
      name: '報告OS',
      content:
        '# 報告OS（読んでるだけ防止）\n\n- 結論：Green / Yellow / Red\n- 変化：先週から何が変わった？\n- 詰まり：いま最大の詰まりは？\n- 次の一手：何をいつまでに？\n- 求める判断：Yes/No（もしくは選択肢A/B）',
      order: 8,
      updated_at: now(),
    },
    {
      id: 'rule-decision',
      name: '意思決定OS',
      content:
        '# 意思決定（A/B/推奨）\n\n- 目的：\n- 制約：\n- 選択肢A（メリ/デメ/コスト/リスク）：\n- 選択肢B（メリ/デメ/コスト/リスク）：\n- 推奨（あなたの判断）：\n- 決めたい期限：\n- 決まった後の実行（オーナー/期限）：',
      order: 9,
      updated_at: now(),
    },
  ],
  speech_templates: [
    {
      id: 'speech-report',
      name: '報告',
      content:
        '【状況】Green/Yellow/Red\n【変化】（先週からの差分）\n【詰まり】（最大の詰まり1つ）\n【次の一手】（オーナー/期限）\n【判断依頼】（Yes/No or A/B）',
      order: 1,
      updated_at: now(),
    },
    {
      id: 'speech-consult',
      name: '相談',
      content:
        '【論点】（判断してほしいこと）\n【事実】（前提/制約/期限）\n【A案】（自分の判断案）\n【リスク】（主要なもの1-2）\n【判断】A案で進めてよいですか？（Yes/No）',
      order: 2,
      updated_at: now(),
    },
    {
      id: 'speech-request',
      name: '依頼',
      content:
        '【依頼】（やってほしいこと）\n【期限】（いつまでに）\n【期待成果】（完成状態）\n【前提】（制約/参考）\n【サポート】（困ったらここに聞いて）',
      order: 3,
      updated_at: now(),
    },
    {
      id: 'speech-alignment',
      name: '合意形成',
      content:
        '【決定】（決まったこと）\n【未決】（保留と理由）\n【宿題】（担当/期限/成果物）\n【次回】（目的と決めること）',
      order: 4,
      updated_at: now(),
    },
    {
      id: 'speech-review',
      name: 'レビュー',
      content:
        '【対象】（URL/添付）\n【観点】（見るポイント）\n【指摘】（優先度つき）\n【次アクション】（誰がいつまでに何を直す）',
      order: 5,
      updated_at: now(),
    },
  ],
  exception_patterns: [],
  tasks: [],
  tickets: [],
  selection_history: [],
  app_state: {
    current_phase_id: 'wf-0',
    current_hat_id: 'hat-ai-gm',
    current_rule_id: 'rule-discovery',
    current_speech_id: 'speech-report',
    last_opened_at: now(),
  },
  next_ticket_id: 1,
  next_history_id: 1,
  next_pattern_id: 1,
  next_task_id: 1,
  updated_at: now(),
})
