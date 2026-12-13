export interface CourseWork {
  id: string;
  title: string;
  status: string;
  deadlineText: string;
  detailUrl: string;
}

export function isSubmittedStatus(status: string): boolean {
  return /^(待批阅|已完成|已提交|已交|已批阅|待批改|已批改|已评分)/.test(status.trim());
}

export function isWorkRead(work: CourseWork, overrides: Record<string, boolean>): boolean {
  return overrides[work.id] ?? isSubmittedStatus(work.status);
}

export function workBadgeCount(works: CourseWork[], read: Record<string, boolean>): number {
  return works.filter((work: CourseWork) => work.status.trim() === '未交' && !isWorkRead(work, read)).length;
}
