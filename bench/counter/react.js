import React, { useState } from "react";
import { createRoot } from "react-dom/client";
function App() {
  const [count, setCount] = useState(0);
  return React.createElement("button", { onClick: () => setCount(count + 1) }, `Count: ${count} / ${count * 2}`);
}
createRoot(document.getElementById("app")).render(React.createElement(App));
