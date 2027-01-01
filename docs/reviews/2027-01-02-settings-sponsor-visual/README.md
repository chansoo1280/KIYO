# KIYO developer sponsorship: exact CI visual evidence

Source: [GitHub Actions run 53214071176, artifact 18432410395](https://github.com/chansoo1280/KIYO/actions/runs/53214071176/artifacts/18432410395).
Base dev: 22c40efc2aac97135ce75a1c77c015b88f81975b
CI synthetic merge candidate: fed07e96836e57bf6d44e4590322af3bece42c0d
PR #227 head: a9e95041c5a27ae45ad4d294738e3e938123fe18.
152/158 equal; only six settings screens differ, no missing/new screens. License views match the updated base. Functional web E2E, test and Android succeeded.
Only the developer sponsorship row was added to the Help section. The compact fixed footer falls within the full-page capture for both sides; that pre-existing screenshot property is unchanged.
The PNGs are byte-identical to original comparator before/actual/diff evidence. No review approval has been recorded by this evidence commit.

| Screen | Before size | After size | Base SHA256 | Candidate SHA256 | Overlap changed pixel bounds |
| --- | --- | --- | --- | --- | --- |
| compact/all-pages.spec.ts/settings-android-fixture.png | 320x716 | 320x769 | bd512ae56f81196dd9430961f6723b0efcb784ee97bf4f00792c54586d985b3f | 0877e09f8efbf8dd92f39558241d18052e5a3434608010a50e0e9d24415f7c91 | 18,578..301,664 |
| compact/all-pages.spec.ts/settings-dark-large.png | 320x692 | 320x745 | 3fccd0c42b08ee652a1e3f5cc44ba06a14d2964b90231e77931428783dadefed | 9a5752953da5b57bc4db3cee96b12f48230e5f537a597eaa33a0fa2c5a612a54 | 18,568..301,640 |
| compact/all-pages.spec.ts/settings.png | 320x666 | 320x719 | 817cc7af48a08476123f01d80c88e3ee7356d66d6e09f000b2e665ef2c113efc | 190370e3b99c5f7ab26cb2285784b485c57d5222933d7e4c555403cfdceb612f | 18,568..301,614 |
| phone/all-pages.spec.ts/settings-android-fixture.png | 384x796 | 384x796 | 6721f09ab08d14ab9be5fb8300da5a484b93bf9ab89b4e2e2908067258a264b0 | feee48ce52f862da6c73bf66ba374c8c41f980ebe1c15cc70ec448b89301bfe0 | 18,578..365,664 |
| phone/all-pages.spec.ts/settings-dark-large.png | 384x796 | 384x796 | c06da23912a29ad1f629cc6a6ec2c454fe8ec5b16f91d401935d86fd301ad1f0 | 1bf714d0e59394b44abe315db66b14b2c778942c32a2033ce3f8e195e440e266 | 18,554..365,640 |
| phone/all-pages.spec.ts/settings.png | 384x796 | 384x796 | a9386b1ec8db0dab6b9ebbcd5c870ba7343e1c190c94cf759d4fadc4b41c6471 | 1ce628983fb83de44d2e08072bfbff35185b3c73e7d66b384f105ad8af5bd764 | 18,528..365,614 |

### compact/all-pages.spec.ts/settings-android-fixture.png
![before](compact-settings-android-fixture-before.png)
![after](compact-settings-android-fixture-after.png)
![diff](compact-settings-android-fixture-diff.png)

### compact/all-pages.spec.ts/settings-dark-large.png
![before](compact-settings-dark-large-before.png)
![after](compact-settings-dark-large-after.png)
![diff](compact-settings-dark-large-diff.png)

### compact/all-pages.spec.ts/settings.png
![before](compact-settings-before.png)
![after](compact-settings-after.png)
![diff](compact-settings-diff.png)

### phone/all-pages.spec.ts/settings-android-fixture.png
![before](phone-settings-android-fixture-before.png)
![after](phone-settings-android-fixture-after.png)
![diff](phone-settings-android-fixture-diff.png)

### phone/all-pages.spec.ts/settings-dark-large.png
![before](phone-settings-dark-large-before.png)
![after](phone-settings-dark-large-after.png)
![diff](phone-settings-dark-large-diff.png)

### phone/all-pages.spec.ts/settings.png
![before](phone-settings-before.png)
![after](phone-settings-after.png)
![diff](phone-settings-diff.png)
