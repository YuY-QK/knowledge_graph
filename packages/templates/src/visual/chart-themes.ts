/** 统计图的主题：标题、单位和各项的名字，最多 6 项。line 表示按时间排，能画成折线 */
export const CHART_THEMES = {
  fruit: { title: '喜欢吃的水果', unit: '人', line: false, items: ['苹果', '香蕉', '梨', '桃子', '葡萄', '西瓜'] },
  sport: { title: '喜欢的运动', unit: '人', line: false, items: ['跑步', '跳绳', '游泳', '踢球', '打球', '骑车'] },
  week: { title: '图书角借出的书', unit: '本', line: true, items: ['周一', '周二', '周三', '周四', '周五', '周六'] },
  month: { title: '每月用水', unit: '吨', line: true, items: ['1月', '2月', '3月', '4月', '5月', '6月'] },
} as const;

export type ChartTheme = keyof typeof CHART_THEMES;

/** 最高画这么多格 */
export const CHART_ROWS = 10;
