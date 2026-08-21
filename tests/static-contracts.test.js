const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const read = file => fs.readFileSync(path.join(root, file), 'utf8')

test('client service has no direct document database access', () => {
  const source = read('services/cloud.js')
  assert.doesNotMatch(source, /wx\.cloud\.database\s*\(/)
  assert.doesNotMatch(source, /\.collection\s*\(/)
})

test('database collections are provisioned during deployment, never from runtime requests', () => {
  for (const file of [
    'app.js',
    'services/cloud.js',
    'cloudfunctions/pet-profile/index.js',
    'cloudfunctions/island-agent/index.js'
  ]) {
    const source = read(file)
    assert.doesNotMatch(source, /createCollection\s*\(/, `${file} still creates collections at runtime`)
    assert.doesNotMatch(source, /action\s*[:=]{1,3}\s*['"]setup['"]|callCloud\s*\(\s*['"]setup['"]/, `${file} still exposes or calls setup`)
  }
})

test('cold start uses the pet home as the session-aware entry page', () => {
  const app = JSON.parse(read('app.json'))
  const home = read('pages/index/index.js')
  assert.equal(app.pages[0], 'pages/index/index')
  assert.match(home, /if\s*\(\s*!pet\s*\)[\s\S]*wx\.reLaunch\s*\(\s*\{\s*url:\s*['"]\/pages\/intro\/intro['"]/)
})

test('DevTools compile conditions never force the onboarding page on every rebuild', () => {
  const privateConfig = JSON.parse(read('project.private.config.json'))
  const modes = privateConfig.condition && privateConfig.condition.miniprogram && privateConfig.condition.miniprogram.list || []
  assert.equal(modes.some(item => item.pathName === 'pages/intro/intro'), false)
})

test('pet session is cached after creation and hydrated on the next app launch', () => {
  const app = read('app.js')
  const service = read('services/cloud.js')
  assert.match(app, /petSession\.read\s*\(/)
  assert.match(service, /petSession\.write\s*\(/)
  assert.match(service, /function\s+getCachedPet\s*\(/)
  assert.match(service, /getCachedPet/)
})

test('tab pages distinguish loading from a real no-pet state', () => {
  for (const page of ['index', 'island', 'story', 'profile']) {
    const js = read(`pages/${page}/${page}.js`)
    const wxml = read(`pages/${page}/${page}.wxml`)
    assert.match(js, /loading:/, `${page} has no loading state`)
    assert.match(wxml, /loading/, `${page} does not render a loading state`)
  }
  assert.match(read('pages/index/index.js'), /this\.setData\(\{\s*hasPet:\s*true,\s*pet/)
  assert.match(read('pages/index/index.js'), /getRecentSyncs[\s\S]*catch/)
})

test('every pet-dependent page restores the session before rendering an empty state', () => {
  const pageFiles = [
    'pages/index/index.js',
    'pages/island/island.js',
    'pages/story/story.js',
    'pages/profile/profile.js',
    'pages/scene/scene.js',
    'pages/friends/friends.js',
    'pages/challenge/challenge.js'
  ]

  for (const file of pageFiles) {
    const source = read(file)
    assert.match(source, /getCachedPet\(\)/, `${file} must hydrate the last confirmed pet`)
    assert.match(source, /loading/, `${file} must distinguish loading from no pet`)
  }

  const intro = read('pages/intro/intro.js')
  assert.match(intro, /getCachedPet\(\)/)
  assert.match(intro, /switchTab\(\{ url: '\/pages\/index\/index' \}\)/)
})

test('Skyline pages use flex layouts and precomputed dynamic styles', () => {
  for (const page of ['index', 'sync']) {
    assert.doesNotMatch(read(`pages/${page}/${page}.wxss`), /display:\s*grid|grid-template/)
  }
  for (const page of ['create', 'island', 'profile', 'sync']) {
    const wxml = read(`pages/${page}/${page}.wxml`)
    assert.doesNotMatch(wxml, /style=["'][^"']*\{\{[^}]+\}\}%/)
  }
})

test('creation starts from user input and updates photo slots without nested dynamic setData', () => {
  const js = read('pages/create/create.js')
  assert.match(js, /name:\s*['"]['"]/)
  assert.match(js, /speciesIndex:\s*-1/)
  assert.match(js, /breedIndex:\s*-1/)
  assert.doesNotMatch(js, /\[`photos\[\$\{idx\}\]\.path`\]/)
  assert.match(js, /this\.setData\(\{\s*photos\s*\}\)/)
})

test('cloud media is resolved to temporary display URLs without losing file IDs', () => {
  const source = read('services/cloud.js')
  assert.match(source, /wx\.cloud\.getTempFileURL/)
  assert.match(source, /avatarFileID/)
  assert.match(source, /digitalAvatarFileID/)
  assert.match(source, /thumbFileID/)
  assert.match(source, /photos\[0\]/, 'older pet records should use their first photo as the real-pet avatar')
})

test('sync uploads are retained immediately and reused for safe retries', () => {
  const source = read('pages/sync/sync.js')
  assert.match(source, /this\._uploaded\s*=\s*\{\s*mediaFileID,\s*thumbFileID:\s*['"]['"]\s*\}/)
  assert.match(source, /this\._uploaded\s*&&\s*this\._uploaded\.mediaFileID/)
})

test('missing optional AI and agent collections degrade without blocking the core pet flow', () => {
  const syncPage = read('pages/sync/sync.js')
  const islandAgent = read('cloudfunctions/island-agent/index.js')
  const storyService = read('cloudfunctions/story-service/index.js')
  assert.match(syncPage, /this\._uploaded[\s\S]*manualMode:\s*true/)
  assert.match(islandAgent, /appendAgentEvent[\s\S]*\.catch\s*\(/)
  assert.match(storyService, /optionalCollection\(['"]syncs['"]/)
  assert.match(storyService, /optionalCollection/)
})

test('cloud AI function uses a supported SDK and the server AI entry point', () => {
  const pkg = JSON.parse(read('cloudfunctions/behavior-analysis/package.json'))
  const source = read('cloudfunctions/behavior-analysis/index.js')
  assert.match(pkg.dependencies['wx-server-sdk'], /^(\^|~|>=)?[34]\./)
  assert.match(source, /cloud\.ai\s*\(\)/)
  assert.match(source, /createApplication\s*\(\s*\{\s*repo\s*:/s)
  assert.doesNotMatch(source, /cloud\.extend\.AI/)
})

test('privileged progression is authorized and committed in a server transaction', () => {
  const source = read('cloudfunctions/island-agent/index.js')
  assert.match(source, /cloud\.getWXContext\s*\(\)/)
  assert.match(source, /db\.runTransaction\s*\(/)
  assert.match(source, /_openid/)
  assert.match(source, /eventId/)
  assert.doesNotMatch(source, /return\s*\{[^}]*openid\s*:/s)
})

test('Pet Agent has a real server timer trigger, not only a page lifecycle hook', () => {
  const config = JSON.parse(read('cloudfunctions/island-agent/config.json'))
  const source = read('cloudfunctions/island-agent/index.js')
  assert.ok(Array.isArray(config.triggers) && config.triggers.some(item => item.type === 'timer'))
  assert.match(source, /scheduledAgentTick/)
  assert.match(source, /Type\s*===\s*['"]Timer['"]|TriggerName/)
})

test('digital avatar generation uses a server image model and never publishes the raw photo fallback', () => {
  const source = read('cloudfunctions/avatar-generation/index.js')
  assert.match(source, /createImageModel\s*\(\s*['"]hunyuan-image['"]\s*\)/)
  assert.match(source, /action\s*===\s*['"]generateAvatar['"]|generateAvatar\s*\(/)
  assert.doesNotMatch(source, /avatar:\s*pet\.digitalAvatar\s*\|\|\s*pet\.avatar/)
  assert.doesNotMatch(source, /friendAvatar:\s*other\.digitalAvatar\s*\|\|\s*other\.avatar/)
})

test('a failed first avatar generation can be retried from the profile', () => {
  assert.match(read('pages/profile/profile.wxml'), /bindtap=["']regenerateAvatar["']/)
  assert.match(read('pages/profile/profile.js'), /regenerateAvatar\s*\(/)
})

test('create flow preserves a saved pet when avatar generation is unavailable', () => {
  const source = read('pages/create/create.js')
  assert.match(source, /createdPet\s*\|\|\s*await service\.getMyPet\(\)/)
  assert.match(source, /avatarPending/)
  assert.match(source, /pet\s*&&\s*pet\.birthday/)
})

test('pet creation continues with a fallback avatar while AI runs in background', () => {
  const page = read('pages/create/create.js')
  const service = read('services/cloud.js')
  const profile = read('pages/profile/profile.wxml')
  assert.match(page, /service\.generateAvatar\(pet\.petId\)\.catch\s*\(/)
  assert.match(page, /this\.goIsland\(\)/)
  assert.doesNotMatch(page, /return\s+await\s+service\.generateAvatar\(pet\.petId\)/)
  assert.match(service, /DEFAULT_DIGITAL_AVATAR\s*=\s*['"]\/assets\/illustrations\/cyber-cat\.png['"]/)
  assert.match(service, /copy\.digitalAvatar\s*=.*DEFAULT_DIGITAL_AVATAR/)
  assert.match(profile, /!pet\.digitalAvatarFileID/)
})

test('avatar cloud function has a long SDK request timeout', () => {
  const source = read('cloudfunctions/avatar-generation/index.js')
  assert.match(source, /cloud\.init\(\{\s*env:\s*cloud\.DYNAMIC_CURRENT_ENV,\s*timeout:\s*150000\s*\}\)/)
})

test('an uploaded digital avatar is removed if its pet update fails', () => {
  const source = read('cloudfunctions/avatar-generation/index.js')
  assert.match(source, /uploaded\.fileID[\s\S]*cloud\.deleteFile\s*\(\s*\{\s*fileList:\s*\[uploaded\.fileID\]/)
})

test('cloud responses do not expose the caller identity or internal pet document IDs', () => {
  const source = read('cloudfunctions/pet-profile/index.js')
  assert.match(source, /function cleanClientDocument/)
  assert.match(source, /delete copy\._openid/)
  assert.match(source, /delete copy\._id/)
})

test('cloud actions are split by business function', () => {
  const config = JSON.parse(read('cloudbaserc.example.json'))
  const names = config.functions.map(item => item.name).sort()
  assert.deepEqual(names, ['avatar-generation', 'behavior-analysis', 'island-agent', 'pet-profile', 'story-service'])
  assert.doesNotMatch(read('services/cloud.js'), /CLOUD_FUNC\s*=\s*['"]analyze-behavior['"]/)
  for (const name of names) {
    assert.ok(fs.existsSync(path.join(root, 'cloudfunctions', name, 'index.js')), `${name} entry missing`)
  }
})

test('every page using the shared navbar initializes navigation metrics', () => {
  const pageRoot = path.join(root, 'pages')
  for (const name of fs.readdirSync(pageRoot)) {
    const wxmlPath = path.join(pageRoot, name, `${name}.wxml`)
    const jsPath = path.join(pageRoot, name, `${name}.js`)
    if (!fs.existsSync(wxmlPath) || !read(path.relative(root, wxmlPath)).includes('<navbar')) continue
    const js = read(path.relative(root, jsPath))
    assert.match(js, /navBarHeight/, `${name} does not initialize navBarHeight`)
  }
})

test('custom tab bar uses real local icon assets instead of emoji', () => {
  const source = read('custom-tab-bar/index.js')
  assert.doesNotMatch(source, /[🏠🏝️📖👤🐾]/u)
  const assetMatches = [...source.matchAll(/(?:icon|iconActive):\s*['"]([^'"]+)['"]/g)].map(m => m[1])
  assert.ok(assetMatches.length >= 8)
  for (const asset of assetMatches) {
    assert.ok(fs.existsSync(path.join(root, asset.replace(/^\//, ''))), `missing tab asset ${asset}`)
  }
})

test('Skyline tab pages scroll explicitly and the custom tab bar owns the touch layer', () => {
  const tabBarWxml = read('custom-tab-bar/index.wxml')
  const tabBarJs = read('custom-tab-bar/index.js')
  assert.match(tabBarWxml, /<cover-view[^>]*class="tab-bar"[^>]*bindtap="switchTab"/)
  assert.match(tabBarWxml, /<cover-image[^>]*class="tab-icon"/)
  assert.match(tabBarWxml, /data-path="\{\{item\.pagePath\}\}"/)
  assert.match(tabBarJs, /const item\s*=\s*this\.data\.list\[index\]/)
  assert.match(tabBarJs, /const path\s*=\s*dataset\.path\s*\|\|\s*\(item\s*&&\s*item\.pagePath\)/)
  assert.match(tabBarJs, /clientX|detail\.x/)
  assert.match(tabBarJs, /wx\.switchTab\(\{[\s\S]*url:\s*path/)

  for (const file of [
    'pages/index/index.wxml',
    'pages/story/story.wxml',
    'pages/profile/profile.wxml'
  ]) {
    const source = read(file)
    assert.match(source, /<scroll-view[^>]*type="list"[^>]*scroll-y/, `${file} must declare a Skyline list scroll container`)
    assert.match(source, /show-scrollbar="\{\{false\}\}"/)
  }

  for (const file of ['pages/index/index.json', 'pages/story/story.json', 'pages/profile/profile.json']) {
    const config = JSON.parse(read(file))
    assert.equal(config.disableScroll, true, `${file} must disable page-level scrolling`)
  }
})

test('all local image sources referenced by WXML exist', () => {
  const pageRoot = path.join(root, 'pages')
  const wxmlFiles = []
  for (const name of fs.readdirSync(pageRoot)) {
    const file = path.join(pageRoot, name, `${name}.wxml`)
    if (fs.existsSync(file)) wxmlFiles.push(file)
  }
  for (const file of wxmlFiles) {
    const source = fs.readFileSync(file, 'utf8')
    for (const match of source.matchAll(/src=["'](\/[A-Za-z0-9_./-]+)["']/g)) {
      assert.ok(fs.existsSync(path.join(root, match[1].slice(1))), `${file} references missing ${match[1]}`)
    }
  }
})

test('the selected Skyline renderer is enabled consistently in DevTools', () => {
  const app = JSON.parse(read('app.json'))
  const project = JSON.parse(read('project.config.json'))
  assert.equal(app.renderer, 'skyline')
  assert.equal(project.setting.skylineRenderEnable, true)
})

test('development references are excluded from the mini-program upload package', () => {
  const project = JSON.parse(read('project.config.json'))
  const ignored = new Set((project.packOptions.ignore || []).map(item => item.value))
  for (const value of ['docs', 'tests', '.agents', 'cloudbaserc.example.json']) assert.ok(ignored.has(value), `pack ignore missing ${value}`)
})
