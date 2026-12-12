/** The start of every query key of one data source. The resolved params follow it. */
export const sourceKey = (dataSourceId: string) => ['tileloom', dataSourceId] as const;
