import React from "react";
import ReactDOM from "react-dom/client";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "./styles/base.css";
import "./styles/account.css";
import "./styles/shell.css";
import "./styles/home.css";
import "./styles/run.css";
import "./styles/result.css";
import "./styles/records.css";
import "./services/theme"; // 기기 테마 변경을 바로 따라가도록 시작할 때 구독합니다.
import App from "./App";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);