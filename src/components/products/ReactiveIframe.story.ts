import { h } from 'vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import ReactiveIframe from './ReactiveIframe.vue'

const space = '<div style="height: 1500px"></div>'

const report = `<!doctype html><html><head><title>Bulletin</title></head><body>
  <h1 id="start">Bulletin</h1>
  <a href="#levels">Levels</a>
  <a href="#flows">Flows</a>
  <a href="#High water">High water</a>
  <a href="#Überblick">Overview</a>
  <a href="#box">In the box</a>
  <a href="#levels" target="_blank">Levels in a new tab</a>
  <a href="${globalThis.location.origin}/test-other.html">Other page</a>
  <svg width="100" height="20"><a href="#levels"><text y="15">Drawing</text></a></svg>
  <img alt="Map" usemap="#map" width="40" height="40" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">
  <map name="map"><area alt="Map area" href="#levels" shape="rect" coords="0,0,40,40"></map>
  ${space}<h2 id="levels"><b>Levels of today</b></h2>
  ${space}<a name="flows">Flows of today</a>
  ${space}<h2 id="High water">High water of today</h2>
  ${space}<h2 id="Überblick">Overview of today</h2>
  <div style="height: 200px; overflow: auto">${space}<p id="box">Text in the box</p>${space}</div>
  ${space}<a href="#">To the top</a> <a href="#top">Also to the top</a>
</body></html>`

/** A report with links within the page, in a view that scrolls */
export const LinksWithinPage = () => {
  const src = URL.createObjectURL(new Blob([report], { type: 'text/html' }))
  return h('div', { style: { height: '500px', position: 'relative' } }, [
    h(UiToolbar, () => 'Toolbar'),
    h(
      'div',
      {
        'data-testid': 'scroller',
        style: { height: '452px', overflow: 'auto', padding: '20px' },
      },
      h(ReactiveIframe, { src, style: { width: '700px' } }),
    ),
  ])
}
