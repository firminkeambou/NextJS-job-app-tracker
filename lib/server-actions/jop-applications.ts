'use server'; // this directive is for server-actions
import { revalidatePath } from 'next/cache';
import { getSession } from '../auth/auth';
import { Board, Column, JobApplication } from '../models';
import connectDB from '../mongoose-db';

interface JobApplicationData {
  company: string;
  position: string;
  location?: string;
  notes?: string;
  salary?: string;
  jobUrl?: string;
  columnId: string;
  boardId: string;
  tags?: string[];
  description?: string;
}
//server actions replace API in some case
// under the hood, React creates a post request for every server action that is called in a client component
//server actions are suitable for mutations (creating, updating, or deleting data), not for fectching data, because under the hood,   they execute sequentially via POST requests and bypass standard HTTP caching.
export async function createJobApplication(data: JobApplicationData) {
  const session = await getSession();
  if (!session?.user) {
    return { error: 'Unauthorized' };
  }
  //it doesn't matter how many times you call connectDB() as mongo db in the file @lib/mongoose-db.ts handle that
  await connectDB();
  const {
    company,
    position,
    location,
    notes,
    salary,
    jobUrl,
    columnId,
    boardId,
    tags,
    description,
  } = data;

  if (!company || !position || !columnId || !boardId) {
    return { error: 'Missing required fields' };
  }
  // Verify board ownership
  const board = await Board.findOne({
    _id: boardId,
    userId: session.user.id,
  });
  if (!board) {
    return { error: 'Board not found' };
  }
  // Verify column belongs to board

  const column = await Column.findOne({
    _id: columnId,
    boardId: boardId,
  });

  if (!column) {
    return { error: 'Column not found' };
  }
  const maxOrder = (await JobApplication.findOne({ columnId })
    .sort({ order: -1 }) // sorting in a descending order "column order"
    .select('order') // keeping only the column order
    .lean()) as { order: number } | null; // turning it into plain javaScript update

  const jobApplication = await JobApplication.create({
    company,
    position,
    location,
    notes,
    salary,
    jobUrl,
    columnId,
    boardId,
    userId: session.user.id,
    tags: tags || [],
    description,
    status: 'applied',
    order: maxOrder ? maxOrder.order + 1 : 0,
  });
  // the below code updates the jobApplications field in the collection "Column" by pushing at the very end the just created "job application"
  await Column.findByIdAndUpdate(columnId, {
    $push: { jobApplications: jobApplication._id },
  });

  //revalidatePath is a Next.js server function that invalidates cached data on-demand for a specific route path, forcing Next.js to fetch fresh data the next time that route is visited
  revalidatePath('/dashboard'); // allowing the system to refetch data the next time this route is invoked

  return { data: JSON.parse(JSON.stringify(jobApplication)) };
}

// update job application
export async function updateJobApplication(
  id: string,
  updates: {
    company?: string;
    position?: string;
    location?: string;
    notes?: string;
    salary?: string;
    jobUrl?: string;
    columnId?: string;
    order?: number;
    tags?: string[];
    description?: string;
  },
) {
  const session = await getSession();

  if (!session?.user) {
    return { error: 'Unauthorized' };
  }

  const jobApplication = await JobApplication.findById(id);

  if (!jobApplication) {
    return { error: 'Job application not found' };
  }

  if (jobApplication.userId !== session.user.id) {
    return { error: 'Unauthorized' };
  }

  const { columnId, order, ...otherUpdates } = updates;

  const updatesToApply: Partial<{
    company: string;
    position: string;
    location: string;
    notes: string;
    salary: string;
    jobUrl: string;
    columnId: string;
    order: number;
    tags: string[];
    description: string;
  }> = otherUpdates;

  const currentColumnId = jobApplication.columnId.toString();
  const newColumnId = columnId?.toString();

  const isMovingToDifferentColumn =
    newColumnId && newColumnId !== currentColumnId;

  if (isMovingToDifferentColumn) {
    await Column.findByIdAndUpdate(currentColumnId, {
      $pull: { jobApplications: id }, //remove the job application from the current column's jobApplications array
    });

    const jobsInTargetColumn = await JobApplication.find({
      columnId: newColumnId,
      _id: { $ne: id }, // not equal exclude the current job application from the list
    })
      .sort({ order: 1 })
      .lean();

    let newOrderValue: number;

    if (order !== undefined && order !== null) {
      newOrderValue = order * 100;

      const jobsThatNeedToShift = jobsInTargetColumn.slice(order);
      for (const job of jobsThatNeedToShift) {
        await JobApplication.findByIdAndUpdate(job._id, {
          $set: { order: job.order + 100 },
        });
      }
    } else {
      if (jobsInTargetColumn.length > 0) {
        const lastJobOrder =
          jobsInTargetColumn[jobsInTargetColumn.length - 1].order || 0;
        newOrderValue = lastJobOrder + 100;
      } else {
        newOrderValue = 0;
      }
    }

    updatesToApply.columnId = newColumnId;
    updatesToApply.order = newOrderValue;

    await Column.findByIdAndUpdate(newColumnId, {
      $push: { jobApplications: id },
    });
  } else if (order !== undefined && order !== null) {
    const otherJobsInColumn = await JobApplication.find({
      columnId: currentColumnId,
      _id: { $ne: id },
    })
      .sort({ order: 1 })
      .lean();

    const currentJobOrder = jobApplication.order || 0;
    const currentPositionIndex = otherJobsInColumn.findIndex(
      (job) => job.order > currentJobOrder,
    );
    const oldPositionindex =
      currentPositionIndex === -1
        ? otherJobsInColumn.length
        : currentPositionIndex;

    const newOrderValue = order * 100;

    if (order < oldPositionindex) {
      const jobsToShiftDown = otherJobsInColumn.slice(order, oldPositionindex);

      for (const job of jobsToShiftDown) {
        await JobApplication.findByIdAndUpdate(job._id, {
          $set: { order: job.order + 100 }, // shifting the order of the jobs down to make space for the moved job
        });
      }
    } else if (order > oldPositionindex) {
      const jobsToShiftUp = otherJobsInColumn.slice(oldPositionindex, order);
      for (const job of jobsToShiftUp) {
        const newOrder = Math.max(0, job.order - 100);
        await JobApplication.findByIdAndUpdate(job._id, {
          $set: { order: newOrder },
        });
      }
    }

    updatesToApply.order = newOrderValue;
  }

  const updated = await JobApplication.findByIdAndUpdate(id, updatesToApply, {
    new: true, // return the updated document
  });

  revalidatePath('/dashboard');

  return { data: JSON.parse(JSON.stringify(updated)) };
}

export async function deleteJobApplication(id: string) {
  const session = await getSession();

  if (!session?.user) {
    return { error: 'Unauthorized' };
  }

  const jobApplication = await JobApplication.findById(id);

  if (!jobApplication) {
    return { error: 'Job application not found' };
  }

  if (jobApplication.userId !== session.user.id) {
    return { error: 'Unauthorized' };
  }

  await Column.findByIdAndUpdate(jobApplication.columnId, {
    $pull: { jobApplications: id },
  });

  await JobApplication.deleteOne({ _id: id });
  revalidatePath('/dashboard');

  return { success: true };
}
