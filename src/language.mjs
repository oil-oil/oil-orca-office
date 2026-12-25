// Which language the office speaks. Orca's own unless somebody picked one.
export const LANGS = ['auto', 'zh', 'en']
export function spoken(choice, locale) {
  return choice === 'zh' || choice === 'en' ? choice : /^zh/i.test(locale || '') ? 'zh' : 'en'
}
/** The few words the worker says itself. */
export const notes = {
  zh: {
    status: (busy, asks) => busy + ' 人在忙 · ' + asks + ' 件等你',
    lost: '没有找到 Orca 命令行，请从右侧边栏打开 Oil Office。',
  },
  en: {
    status: (busy, asks) => busy + ' busy · ' + asks + (asks === 1 ? ' needs you' : ' need you'),
    lost: 'Orca CLI unavailable. Open Oil Office from the right sidebar.',
  },
}
