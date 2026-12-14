// PAL_APP=parent|attend 로 윈도우 설치 파일(EXE)을 만들어요.  예) PAL_APP=attend npx electron-builder --win nsis --config electron-builder.config.cjs
const kind = process.env.PAL_APP === 'attend' ? 'attend' : 'parent';
const P = { parent: { id: 'kr.ramalok.palparents.desktop', name: 'PAL edu 패런츠', exe: 'PAL-parents-setup' }, attend: { id: 'kr.ramalok.palattend.desktop', name: 'PALAttend 출결', exe: 'PAL-attend-setup' } }[kind];
module.exports = {
  appId: P.id, productName: P.name, directories: { output: 'dist/' + kind }, files: ['main.js', 'package.json'],
  extraMetadata: { palApp: kind },
  win: { target: [{ target: 'nsis', arch: ['x64'] }], artifactName: P.exe + '-${version}.${ext}' },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, perMachine: false, shortcutName: P.name },
};
