import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { FirstVapeGuidePage } from './first-vape-guide.page';

const routes: Routes = [
  {
    path: '',
    component: FirstVapeGuidePage,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class FirstVapeGuideRoutingModule {}
