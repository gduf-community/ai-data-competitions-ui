import { use as registerModules } from "echarts/core";
import { EffectScatterChart, LinesChart } from "echarts/charts";
import { GeoComponent, TooltipComponent } from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

registerModules([EffectScatterChart, LinesChart, GeoComponent, TooltipComponent, CanvasRenderer]);
export { getMap, getInstanceByDom, init, registerMap } from "echarts/core";
