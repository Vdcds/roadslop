import React, { Component, useEffect } from "react";
import { GameScene } from "./game/Scene";
import { Interface } from "./components/Interface";
import { installControls } from "./controls/input";
import { audio } from "./audio/sound";

class RenderBoundary extends Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="fallback">
        <h1>Your road needs WebGL.</h1>
        <p>Enable graphics acceleration in your browser, then reload.</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export default function App() {
  useEffect(() => {
    const remove = installControls();
    return () => {
      remove();
      audio.dispose();
    };
  }, []);
  return (
    <RenderBoundary>
      <GameScene />
      <Interface />
    </RenderBoundary>
  );
}
