// Where a business owner starts: their own dashboard, once, when the app is opened normally. A link or a tapped
// notification that leads somewhere else is left alone. Pure.
export function startsOnBusiness(pathname: string, perspective: string, params: Record<string, unknown>): boolean {
  return perspective === "business" && pathname === "/" && Object.keys(params).length === 0;
}
