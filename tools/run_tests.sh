#!/usr/bin/env bash
# AquaWorld full regression: unit tests, smoke tour, click audits, and gameplay playtests.
# Usage: bash tools/run_tests.sh        (takes ~30 minutes; screenshots land in .smoke/)
cd "$(dirname "$0")/.." || exit 1
fail=0
run() { # name, command...
  local name=$1; shift
  local log=".smoke/logs/$name.log"; mkdir -p .smoke/logs
  if "$@" > "$log" 2>&1 && ! grep -qE '(^|\s)FAIL\b|TypeError|ReferenceError|Timeout [0-9]+ms exceeded' "$log"; then
    echo "PASS  $name"
  else
    echo "FAIL  $name   (see $log)"; fail=1
  fi
}
run genetics      node tools/test_genetics2.js
run species-v3    node tools/test_species_v3.js
run smoke         node tools/smoke.js .smoke/smoke
run click-desktop node tools/click_audit.js
run click-phone   node tools/click_audit.js --phone
run fishing       node tools/playtests/fishing/playtest.js desktop
run day           node tools/playtests/day/playtest5.js desktop
run town          node tools/playtests/town/p6test.js
run aquarium-care node tools/playtests/aquarium/t2.js
run breeding-days node tools/playtests/aquarium/t5.js
run dive          node tools/playtests/dive/playtest.js
run story         node tools/playtests/story/playtest.js
run trolling node tools/playtests/trolling/playtest.js
run events        node tools/playtests/events/playtest.js
run boss          node tools/playtests/boss/playtest.js
run chapters78    node tools/playtests/chapters78/playtest.js
run voyage        node tools/playtests/voyage/playtest.js
run pwa           node tools/playtests/pwa/playtest.js
run exhibit       node tools/playtests/exhibit/playtest.js
run life          node tools/playtests/life/playtest.js
run chapters910   node tools/playtests/chapters910/playtest.js
run bubble        node tools/playtests/bubble/playtest.js
run polish        node tools/playtests/polish/playtest.js
run cat           node tools/playtests/cat/playtest.js
run bloodline     node tools/playtests/bloodline/playtest.js
run revival       node tools/playtests/revival/playtest.js
run visual        node tools/playtests/visual/playtest.js
run harbor        node tools/playtests/harbor/playtest.js
run compat        node tools/playtests/compat/playtest.js
run confirm       node tools/playtests/confirm/playtest.js
run play6         node tools/playtests/play6/playtest.js
run click-ipad    node tools/click_audit.js --ipad
run polish5       node tools/playtests/polish5/playtest.js
run guide         node tools/playtests/guide/playtest.js # V6-E
run exploit       node tools/playtests/exploit/playtest.js # V6-N
run ux6           node tools/playtests/ux6/playtest.js
run care6         node tools/playtests/care6/playtest.js
run keepall       node tools/playtests/keepall/playtest.js
run reveal        node tools/playtests/reveal/playtest.js # V6-R
run goals7        node tools/playtests/goals7/playtest.js # V7-E
run day7          node tools/playtests/day7/playtest.js # V7-A
run habits7       node tools/playtests/habits7/playtest.js # V7-F
run gates7        node tools/playtests/gates7/playtest.js # V7-G
run fish7         node tools/playtests/fish7/playtest.js # V7-B
echo; [ $fail = 0 ] && echo "ALL TESTS PASSED" || echo "SOME TESTS FAILED"
exit $fail
