import { createInstance } from 'i18next'
import { initReactI18next } from 'react-i18next'

export const adminI18n = createInstance()
void adminI18n.use(initReactI18next).init({
  lng: 'en',
  fallbackLng: 'en',
  initAsync: false,
  interpolation: { escapeValue: false },
  resources: {
    en: {
      translation: {
        post: 'Posts',
        note: 'Notes',
        page: 'Pages',
        trash: 'Trash',
        settings: 'Settings',
        new: 'New',
        translate: 'Translate',
        restore: 'Restore',
        remove: 'Move to trash',
        published: 'Published',
        scheduled: 'Scheduled',
        draft: 'Draft',
        edited: 'Modified',
        theme: 'Theme',
        account: 'Sign out',
        switch: 'Switch language',
        noResults: 'No matches',
        empty: 'No entries yet',
        search: 'Search by title, tag or slug',
      },
    },
    'zh-CN': {
      translation: {
        post: '文章',
        note: '动态',
        page: '页面',
        trash: '回收站',
        settings: '设置',
        new: '新建',
        translate: '创建翻译',
        restore: '还原',
        remove: '移到回收站',
        published: '已发布',
        scheduled: '定时',
        draft: '草稿',
        edited: '有修改',
        theme: '主题',
        account: '退出',
        switch: '切换语言',
        noResults: '没有匹配的内容',
        empty: '暂无内容',
        search: '搜索标题、标签或链接',
      },
    },
  },
})
