import { Component, input, computed } from '@angular/core';

interface Step {
  step: number;
  label: string;
  done: boolean;
  active: boolean;
}

@Component({
  selector: 'app-progress-stepper',
  standalone: true,
  templateUrl: './progress-stepper.component.html',
  styleUrl: './progress-stepper.component.scss',
})
export class ProgressStepperComponent {
  currentStep = input.required<number>();
  totalSteps = input.required<number>();
  labels = input.required<string[]>();
  completed = input(false);

  steps = computed<Step[]>(() => {
    const total = this.totalSteps();
    const current = this.currentStep();
    const isCompleted = this.completed();
    const labelList = this.labels();

    return Array.from({ length: total }, (_, i) => ({
      step: i + 1,
      label: labelList[i] || `Paso ${i + 1}`,
      done: isCompleted ? true : i + 1 < current,
      active: isCompleted ? false : i + 1 === current,
    }));
  });

  isLast(index: number): boolean {
    return index === this.steps().length - 1;
  }
}
