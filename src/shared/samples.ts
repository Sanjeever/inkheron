import en from './sample.en.md?raw'
import zh from './sample.zh-CN.md?raw'

export const samplePosts = {
  en: {
    title: 'Rain at the window',
    description:
      'How much rain can a pot of mint catch in one morning? A glass, a ruler and a few lines of code.',
    tags: 'Field notes, Rain, Mint',
    markdown: en,
  },
  'zh-CN': {
    title: '窗边的第一场雨',
    description:
      '一场小雨能给薄荷浇多少水？用一只玻璃杯、一把尺和几行代码，记下窗外的雨。',
    tags: '观察笔记, 雨, 薄荷',
    markdown: zh,
  },
}
