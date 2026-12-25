import {
  Form,
  HStack,
  Picker,
  Section,
  Spacer,
  Text,
  TextField,
  Toggle,
  VStack,
} from "scripting"
import type { WidgetConfig } from "./config"

export type UpdateConfig = <K extends keyof WidgetConfig>(key: K, value: WidgetConfig[K]) => void

/** 节假日倒计时二级设置页 */
export function HolidaySettingsView({
  config,
  update,
}: {
  config: WidgetConfig
  update: UpdateConfig
}) {
  const dateRow = (
    title: string,
    hint: string,
    key:
      | "holidayQingming"
      | "holidaySpringBreak"
      | "holidayAutumnBreak"
      | "exclusive1Date"
      | "exclusive2Date"
      | "exclusive3Date"
  ) => (
    <HStack>
      <VStack alignment="leading" spacing={2}>
        <Text>{title}</Text>
        <Text font={11} foregroundStyle="gray">
          {hint}
        </Text>
      </VStack>
      <Spacer />
      <TextField
        foregroundStyle="gray"
        title=""
        value={config[key]}
        prompt="MM/DD"
        frame={{ width: 96 }}
        onChanged={v => update(key, v)}
      />
    </HStack>
  )

  const nameRow = (
    label: string,
    key: "exclusive1Name" | "exclusive2Name" | "exclusive3Name",
    prompt: string
  ) => (
    <HStack>
      <Text>{label}</Text>
      <Spacer />
      <TextField
        foregroundStyle="gray"
        title=""
        value={config[key]}
        prompt={prompt}
        frame={{ width: 140 }}
        onChanged={v => update(key, v)}
      />
    </HStack>
  )

  return (
    <Form navigationTitle="节假日倒计时">
      <Section header={<Text>面板内容</Text>}>
        <Picker
          title="每类显示条目"
          value={String(config.holidayPerCategory)}
          onChanged={(v: string) => update("holidayPerCategory", Number(v) || 1)}
        >
          <Text tag="1">1 个</Text>
          <Text tag="2">2 个</Text>
          <Text tag="3">3 个</Text>
        </Picker>
        <VStack alignment="leading" spacing={4}>
          <Toggle
            title="优先级排序"
            value={config.holidayPrioritySort}
            onChanged={v => update("holidayPrioritySort", v)}
          />
          <Text font={11} foregroundStyle="gray">
            开启后，同一天的重点节日（春节、国庆等）优先展示。
          </Text>
        </VStack>
        <VStack alignment="leading" spacing={4}>
          <Toggle
            title="周末 / 节日变色"
            value={config.holidayWeekendTheme}
            onChanged={v => update("holidayWeekendTheme", v)}
          />
          <Text font={11} foregroundStyle="gray">
            周六周日切换蓝调背景，节日当天切换暖色调；天空照模式下以淡色叠层实现。
          </Text>
        </VStack>
        <Text font={11} foregroundStyle="gray">
          法定 / 民俗 / 国际 / 专属 按 2×2 排列，各类按剩余天数升序取前几项。
        </Text>
      </Section>

      <Section header={<Text>法定节假日</Text>}>
        <Toggle
          title="显示春假 / 秋假"
          value={config.holidaySchoolBreaks}
          onChanged={v => update("holidaySchoolBreaks", v)}
        />
        {dateRow("清明节日期", "留空按天文节气自动计算", "holidayQingming")}
        {dateRow("春假日期", "留空默认清明前 3 天", "holidaySpringBreak")}
        {dateRow("秋假日期", "留空不显示秋假", "holidayAutumnBreak")}
      </Section>

      <Section header={<Text>专属纪念日</Text>}>
        {nameRow("纪念日 1", "exclusive1Name", "名称，如：生日")}
        {dateRow("纪念日 1 日期", "格式 MM/DD", "exclusive1Date")}
        {nameRow("纪念日 2", "exclusive2Name", "留空则不显示")}
        {dateRow("纪念日 2 日期", "格式 MM/DD", "exclusive2Date")}
        {nameRow("纪念日 3", "exclusive3Name", "留空则不显示")}
        {dateRow("纪念日 3 日期", "格式 MM/DD", "exclusive3Date")}
      </Section>
    </Form>
  )
}
