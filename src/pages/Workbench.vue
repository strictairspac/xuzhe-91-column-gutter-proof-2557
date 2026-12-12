<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta } from '../core/workspace'
import { cabinet, threeColumnRun } from '../core/cabinet'
import { controls, scenarios } from '../domain/controls'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const error = ref('')
const receipt = ref<{ scenario: string; unplaced: number; worst?: { title: string; lines: number }; elapsed: number; withdrawn: string[] }>()
const run = computed(() => app.state.runs[0])
const shelf = computed(() => cabinet(app.state))
const threeColumn = computed(() => threeColumnRun(app.state))

function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
  receipt.value = undefined
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const scenario = scenarios[scenarioIndex.value].name
  const started = performance.now()
  const outcome = workspace.run(values.value, scenario, app.state.items.filter(item => !excluded.value.includes(item.id)).map(item => item.id))
  const elapsed = performance.now() - started
  error.value = outcome.error ?? ''
  if (outcome.error || !outcome.snapshot) {
    receipt.value = undefined
    return
  }
  const findings = outcome.snapshot.result.findings.filter(finding => (finding.unplacedLines ?? 0) > 0)
  const worst = findings.sort((a, b) => (b.unplacedLines ?? 0) - (a.unplacedLines ?? 0))[0]
  receipt.value = {
    scenario,
    unplaced: outcome.snapshot.result.unplacedLines ?? 0,
    worst: worst ? { title: worst.title, lines: worst.unplacedLines ?? 0 } : undefined,
    elapsed,
    withdrawn: outcome.withdrawn ?? [],
  }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。" />
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.items" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="app.state.runs.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p class="cabinet-line">交接柜 {{ shelf.used }} / {{ shelf.capacity }} 份 · 腾出空间时只撤未签试样，已签版样与说明不动。</p>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <div v-if="receipt" class="receipt" role="status" data-testid="cabinet-receipt">
          <StatusPill tone="good">已入柜</StatusPill>
          <p><strong>{{ receipt.scenario }}</strong> 已收入交接柜，未排 {{ receipt.unplaced }} 行。
            <small v-if="receipt.worst">其中「{{ receipt.worst.title }}」未排 {{ receipt.worst.lines }} 行；</small>
            <small>试排用时 {{ receipt.elapsed.toFixed(1) }} ms</small></p>
          <p v-if="receipt.withdrawn.length" class="muted">为腾出柜位，撤出未签试样：{{ receipt.withdrawn.join('、') }}。</p>
        </div>
      </form>
      <ResultPanel v-if="run" :result="run.result" />
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>
  </main>
</template>
