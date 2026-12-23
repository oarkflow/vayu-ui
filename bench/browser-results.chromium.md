# Real-browser benchmark (chromium 159.0.8154.110)

Measured 2026-12-23 on darwin/arm64, Node v22.23.5; median of 3 fresh page loads, click-to-last-DOM-mutation time per operation (frame-quantized paint time is shown in the page UI). Lower is better.

| Framework | create 1,000 | update every 10th | swap | select | clear | create 10,000 |
| --- | --- | --- | --- | --- | --- | --- |
| vayu | 7.5 | 0.9 | 0.3 | 0.0 | 3.3 | 52.2 |
| lithe | 5.6 | 1.2 | 0.2 | 0.0 | 2.9 | 37.4 |
| solid | 8.1 | 1.8 | 0.3 | 0.0 | 2.6 | 59.3 |
| svelte | 7.4 | 3.3 | 3.0 | 0.0 | 2.2 | 189.1 |
| vue | 5.8 | 2.6 | 3.1 | 0.0 | 2.6 | 34.2 |
| react | 7.6 | 2.2 | 7.4 | 0.0 | 3.3 | 150.0 |
