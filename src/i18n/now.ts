import { zh } from './copy-zh';
import type { Lang } from './lang';

// 外框、等宽小字和按钮中英两版都用英文
export const nowLabels = {
  kick: 'NOW',
  kickZh: '最近在忙',
  earlier: 'EARLIER ({count}) ↓',
  hideEarlier: 'HIDE EARLIER ↑',
  empty: 'Quiet desk right now.',
  fallback: 'Couldn’t load the latest. See Lately on the home page.',
  fallbackLink: 'Lately →',
  retry: 'Retry',
  link: 'Link →',
} as const;

export type NowCopyKey = 'empty' | 'fallback';

// 只有要读的句子有中文；留空时回落到英文
export const nowText = (lang: Lang) => (key: NowCopyKey) => {
  const translated = lang === 'zh' ? zh.now[key] : '';
  return {
    text: translated || nowLabels[key],
    lang: translated ? 'zh-CN' : 'en',
  };
};
