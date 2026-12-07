import React, { useMemo } from 'react';
import { Polygon } from 'react-leaflet';
import type { Position, Territory } from '../../services/territory';

const STAGGER_STEPS = 12;
const NONE: string[] = [];

type Props = {
  cells: Territory;
  fresh?: string[];
  stagger?: boolean;
  rivals?: Territory;
};

function multiPolygon(cells: Territory, skip: (key: string) => boolean): Position[][][] {
  const polygons: Position[][][] = [];
  for (const key in cells) if (!skip(key)) polygons.push([cells[key].positions]);
  return polygons;
}

function TerritoryLayer({ cells, fresh = NONE, stagger = false, rivals }: Props) {
  const settled = useMemo(() => {
    const freshKeys = new Set(fresh);
    return multiPolygon(cells, key => freshKeys.has(key));
  }, [cells, fresh]);
  const others = useMemo(() => rivals ? multiPolygon(rivals, key => key in cells) : [], [rivals, cells]);

  return <>
    {others.length > 0 && <Polygon positions={others} className="wr-hex is-rival" interactive={false} />}
    {settled.length > 0 && <Polygon positions={settled} className="wr-hex" interactive={false} />}
    {fresh.map((key, index) => {
      const cell = cells[key];
      if (!cell) return null;
      const step = Math.floor(index / fresh.length * STAGGER_STEPS);
      return <Polygon key={key} positions={cell.positions} interactive={false}
        className={stagger ? `wr-hex is-new wr-hex-d${step}` : 'wr-hex is-new'} />;
    })}
  </>;
}

export default React.memo(TerritoryLayer);
