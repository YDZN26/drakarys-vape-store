import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SaltVsFreebaseGuidePage } from './salt-vs-freebase-guide.page';

const routes: Routes = [
  {
    path: '',
    component: SaltVsFreebaseGuidePage,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class SaltVsFreebaseGuideRoutingModule {}
