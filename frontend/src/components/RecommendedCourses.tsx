import React from "react";
import { ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Route } from "lucide-react";
import { MapContainer, Polyline, useMap } from "react-leaflet";
import { loadCourseAsDemo, type DemoRoutePosition } from "../services/customDemoRoute";
import { SUYEONG_A_ROUND_TRIP } from "../services/suyeongACourse";
import { MapTiles } from "./map/MapTiles";
import { RouteEnds } from "./map/CourseMarker";
import "./RecommendedCourses.css";

function FitPreview({ route }: { route: DemoRoutePosition[] }) {
  const map = useMap();
  React.useEffect(() => {
    if (route.length > 1) map.fitBounds(route, { padding: [18, 18], maxZoom: 16 });
  }, [map, route]);
  return null;
}

export default function RecommendedCourses({ onStart }: { onStart: () => void }) {
  const [isOpen, setIsOpen] = React.useState(false);
  const roundTripRoute = SUYEONG_A_ROUND_TRIP;

  if (!isOpen) {
    return (
      <button className="wr-course-link" type="button" onClick={() => setIsOpen(true)}>
        <span className="wr-course-link-mark" aria-hidden="true"><Route /></span>
        <span className="wr-course-link-copy">
          <strong>부산 러닝 코스</strong>
          <span>수영강 A 코스 · 4km</span>
        </span>
        <ChevronRight className="wr-course-link-arrow" aria-hidden="true" />
      </button>
    );
  }

  return (
    <section className="wr-course-page" aria-labelledby="wr-recommended-course-title">
      <button className="wr-course-back" type="button" onClick={() => setIsOpen(false)}>
        <ChevronLeft className="wr-icon-inline" /> 닫기
      </button>
      <div className="wr-recommended-course">
      <div className="wr-recommended-course-heading">
        <div>
          <h2 id="wr-recommended-course-title">부산 러닝 코스</h2>
          <span>달려라 부산 러닝크루가 소개한 코스예요</span>
        </div>
        <span className="wr-course-tag">A · 4km</span>
      </div>

      <div className="wr-recommended-course-map" role="group" aria-label="저장된 수영강 A코스 경로 미리보기">
        <MapContainer
          center={roundTripRoute[0]}
          zoom={15}
          scrollWheelZoom={false}
          dragging={false}
          doubleClickZoom={false}
          touchZoom={false}
          zoomControl={false}
          attributionControl={false}
          style={{ width: "100%", height: "100%" }}
        >
          <FitPreview route={roundTripRoute} />
          <MapTiles />
          <Polyline positions={roundTripRoute} className="wr-route" interactive={false} />
          <RouteEnds route={roundTripRoute} />
        </MapContainer>
      </div>

      <div className="wr-recommended-course-footer">
        <div>
          <strong>수영강 A 코스</strong>
          <span>APEC나루공원(4km) → 좌수영교 → 과정교 → APEC나루공원</span>
        </div>
        <button type="button" onClick={() => { loadCourseAsDemo(roundTripRoute, "수영강 A 코스"); onStart(); }}>
          이 코스 데모로 미리 달려보기
          <ArrowRight className="wr-icon-inline" />
        </button>
      </div>
      <a href="https://runbusancrew.com/course.html" target="_blank" rel="noreferrer">
        러닝크루의 코스 소개 보기 <ArrowUpRight className="wr-icon-inline" />
      </a>
      </div>
    </section>
  );
}
