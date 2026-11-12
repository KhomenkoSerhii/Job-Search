export function sourceIssue(error?: string): 'parser' | 'blocked' | 'missing' | 'network' {
 if (/парсер|JobPosting/.test(error || '')) return 'parser';
 if (/HTTP (403|429)|captcha/i.test(error || '')) return 'blocked';
 if (/HTTP (404|410)|ENOTFOUND/.test(error || '')) return 'missing';
 return 'network';
}
export const issueLabels = {parser: 'Потрібен парсер', blocked: 'Сайт обмежує доступ', missing: 'Сторінка / домен недоступні', network: 'Мережева або інша помилка'};
